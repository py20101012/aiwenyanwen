import type { Auth } from '@cloudbase/js-sdk/auth';

export type EmailUser = { id: string; email: string };
export type EmailChallenge = { email: string; verify: (code: string) => Promise<EmailUser> };
export type EmailAuthClient = {
  getUser: () => Promise<EmailUser | null>;
  subscribe: (listener: (user: EmailUser | null) => void) => () => void;
  sendCode: (email: string) => Promise<EmailChallenge>;
  signOut: () => Promise<void>;
};

// Public environment identifiers only. No SMTP password or cloud management key belongs here.
const env = process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID?.trim() ?? '';
export const emailAuthConfigured = process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN === 'true' && Boolean(env);

export function validEmail(value: string): boolean {
  const email = value.trim();
  if (email.length > 254 || /[\s\u0000-\u001f\u007f]/.test(email)) return false;
  const parts = email.split('@');
  return parts.length === 2 && parts[0].length > 0 && parts[0].length <= 64
    && !parts[0].startsWith('.') && !parts[0].endsWith('.') && !parts[0].includes('..')
    && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(parts[0])
    && parts[1].includes('.') && parts[1].split('.').every(label => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));
}

export function maskEmail(email: string): string {
  if (!validEmail(email)) return '邮箱账号';
  const [name, host] = email.trim().split('@');
  return `${name.slice(0, 1)}***@${host}`;
}

function failure(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const code = 'code' in error ? error.code : '';
  return typeof code === 'string' ? code.toLowerCase() : '';
}

// Do not echo raw service messages: they may include user identifiers or internals.
export function emailAuthError(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth_not_configured': case 'login_type_disabled': case 'unimplemented':
      return '邮箱登录尚未开通，请先以游客身份学习；管理员需要开启腾讯云邮箱登录及邮件代发。';
    case 'invalid_email': return '请填写有效的邮箱地址，例如 name@qq.com。';
    case 'invalid_code': return '请输入邮件中的 6 位数字验证码。';
    case 'invalid_argument': case 'code_expired': case 'unauthenticated': case 'invalid_credentials':
      return '验证码不正确或已过期，请检查邮件，或重新获取验证码。';
    case 'resource_exhausted': case 'max_attempts_exceeded': case 'too_many_requests':
      return '操作较频繁或邮件额度已用完，请稍后再试；你仍可继续游客学习。';
    case 'captcha_required': case 'captcha_invalid':
      return '腾讯云触发了安全验证，本次登录未完成。请稍后重试；不要反复发送验证码，仍可继续游客学习。';
    case 'permission_denied': case 'unauthorized_client':
      return '当前网址未获认证服务许可，请使用正式网站，或联系管理员检查安全域名。';
    case 'storage_unavailable': return '浏览器无法保存登录状态，请允许本站使用浏览器存储后重试；游客学习不受影响。';
    case 'unexpected_auth_response': return '暂未确认登录成功，请重新打开账号窗口检查登录状态。';
    default: return '暂时无法连接认证服务，请检查网络后重试；已保存的学习记录不会因此清除。';
  }
}

function publicUser(value: unknown): EmailUser | null {
  if (!value || typeof value !== 'object') return null;
  const user = value as Record<string, unknown>;
  if (typeof user.id !== 'string' || !user.id || typeof user.email !== 'string' || !validEmail(user.email) || user.is_anonymous === true) return null;
  return { id: user.id, email: user.email };
}

type AuthProvider = Pick<Auth, 'getSession' | 'getUser' | 'onAuthStateChange' | 'signInWithOtp' | 'signOut'>;

// This adapter deliberately has no access to learning progress or its storage key.
export function createEmailAuthClient(auth: AuthProvider): EmailAuthClient {
  return {
    async getUser() {
      const session = await auth.getSession();
      if (session.error) {
        if (errorCode(session.error) === 'unauthenticated') return null;
        throw session.error;
      }
      if (!session.data.session) return null;
      const result = await auth.getUser(true);
      if (result.error) {
        if (errorCode(result.error) === 'unauthenticated') return null;
        throw result.error;
      }
      const user = publicUser(result.data.user);
      if (!user) throw failure('unexpected_auth_response');
      return user;
    },
    subscribe(listener) {
      const { data } = auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') listener(null);
        else if (['SIGNED_IN', 'INITIAL_SESSION', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
          const user = publicUser(session?.user);
          if (user) listener(user);
        }
      });
      return () => data.subscription.unsubscribe();
    },
    async sendCode(value) {
      const email = value.trim();
      if (!validEmail(email)) throw failure('invalid_email');
      // Omit emailRedirectTo: only OTP, never URL tokens or an arbitrary return URL.
      const { data, error } = await auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) throw error;
      const verifyOtp = data.verifyOtp;
      if (!verifyOtp) throw failure('unexpected_auth_response');
      return {
        email,
        async verify(value) {
          const code = value.trim();
          if (!/^\d{6}$/.test(code)) throw failure('invalid_code');
          // The SDK's closure binds this challenge to its email and message ID.
          const result = await verifyOtp({ token: code });
          if (result.error) throw result.error;
          const user = publicUser(result.data.user ?? result.data.session?.user);
          if (!result.data.session || !user) throw failure('unexpected_auth_response');
          return user;
        },
      };
    },
    async signOut() {
      const result = await auth.signOut();
      if (result.error) throw result.error;
    },
  };
}

let clientPromise: Promise<EmailAuthClient> | undefined;
export async function getEmailAuthClient(): Promise<EmailAuthClient> {
  if (!emailAuthConfigured || typeof window === 'undefined') throw failure('auth_not_configured');
  if (!clientPromise) {
    clientPromise = (async () => {
      // Only load identity modules after the visitor opens the account window.
      // Avoid the full SDK's AI/database payload on the reading page.
      const [{ default: cloudbase }, { registerAuth }] = await Promise.all([
        import('@cloudbase/js-sdk/app'), import('@cloudbase/js-sdk/auth'),
      ]);
      registerAuth(cloudbase);
      const app = cloudbase.init({
        env, region: 'ap-shanghai', timeout: 15000, persistence: 'local',
        auth: { detectSessionInUrl: false },
      });
      return createEmailAuthClient(app.auth() as unknown as Auth);
    })().catch(error => { clientPromise = undefined; throw error; });
  }
  return clientPromise;
}
