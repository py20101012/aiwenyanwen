"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  emailAuthConfigured,
  emailAuthError,
  getEmailAuthClient,
  maskEmail,
  validEmail,
  type EmailAuthClient,
  type EmailChallenge,
  type EmailUser,
} from "../lib/email-auth";
import "./email-account.css";

type BusyKind = "restore" | "send" | "verify" | "signout";
type SessionState = "idle" | "loading" | "ready" | "failed";

/** Authentication is deliberately separate from local learning progress. */
export default function EmailAccount() {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const openRef = useRef(false);
  const clientRef = useRef<EmailAuthClient | null>(null);
  const clientPromiseRef = useRef<Promise<EmailAuthClient> | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const operationRef = useRef(0);
  const authVersionRef = useRef(0);
  const busyRef = useRef<{ kind: BusyKind; token: number } | null>(null);
  const emailRef = useRef("");
  const challengeRef = useRef<EmailChallenge | null>(null);
  const cooldownRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<EmailUser | null>(null);
  const [session, setSession] = useState<SessionState>("idle");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [challenge, setChallenge] = useState<EmailChallenge | null>(null);
  const [busy, setBusy] = useState<BusyKind | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!cooldownUntil) return;
    setNow(Date.now());
    if (Date.now() >= cooldownUntil) return;
    const timer = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (timestamp >= cooldownUntil) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  function clearChallenge() {
    challengeRef.current = null;
    setChallenge(null);
    setCode("");
  }

  function begin(kind: BusyKind) {
    if (busyRef.current) return null;
    const token = ++operationRef.current;
    busyRef.current = { kind, token };
    setBusy(kind);
    setError("");
    setMessage("");
    return token;
  }

  function current(token: number) {
    return mountedRef.current && operationRef.current === token;
  }

  function finish(token: number) {
    // A stale operation can release its own lock, never a newer operation's lock.
    if (busyRef.current?.token !== token) return;
    busyRef.current = null;
    if (mountedRef.current) setBusy(null);
  }

  async function ensureClient() {
    if (clientRef.current) return clientRef.current;
    if (!clientPromiseRef.current) {
      clientPromiseRef.current = getEmailAuthClient().then(client => {
        if (mountedRef.current && !unsubscribeRef.current) {
          unsubscribeRef.current = client.subscribe(nextUser => {
            if (!mountedRef.current) return;
            authVersionRef.current += 1;
            setUser(nextUser);
            setSession("ready");
            // A real authentication change outranks an older send/restore result.
            if (nextUser) {
              operationRef.current += 1;
              clearChallenge();
              setError("");
              setMessage("邮箱已验证。学习记录仍保存在本浏览器。");
            } else {
              // An external sign-out invalidates pending verification too. Our
              // own sign-out keeps its token so its final result can be reported.
              if (busyRef.current?.kind !== "signout") operationRef.current += 1;
              clearChallenge();
              emailRef.current = "";
              setEmail("");
              setConsent(false);
              setError("");
              setMessage("登录会话已结束，学习记录仍保留在本浏览器。");
            }
          });
        }
        clientRef.current = client;
        return client;
      }).catch(cause => {
        clientPromiseRef.current = null;
        throw cause;
      });
    }
    return clientPromiseRef.current;
  }

  async function restoreSession() {
    const token = begin("restore");
    if (token === null) return;
    setSession("loading");
    try {
      const client = await ensureClient();
      const authVersion = authVersionRef.current;
      const restoredUser = await client.getUser();
      if (!current(token) || authVersion !== authVersionRef.current) return;
      setUser(restoredUser);
      setSession("ready");
      if (restoredUser) clearChallenge();
    } catch (cause) {
      if (!current(token)) return;
      // Do not turn a failed session lookup into an invented signed-out state.
      setSession("failed");
      setError(`暂时无法确认已有登录状态。${emailAuthError(cause)}`);
    } finally {
      finish(token);
    }
  }

  function showDialog() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    openRef.current = true;
    setOpen(true);
    dialog.showModal();
    headingRef.current?.focus({ preventScroll: true });
    // Recheck on every fresh opening: sessions may expire or change in another
    // tab. Do not interrupt an in-flight send/verify/sign-out on a quick reopen.
    if (emailAuthConfigured && !busyRef.current) void restoreSession();
  }

  function closed() {
    // A queued native close event must not undo an already reopened dialog.
    if (dialogRef.current?.open) return;
    openRef.current = false;
    setOpen(false);
    setCode("");
    // Keep the in-flight request/challenge. Its result must not reopen or focus UI.
    triggerRef.current?.focus({ preventScroll: true });
  }

  function changeEmail(value: string) {
    emailRef.current = value;
    setEmail(value);
    operationRef.current += 1;
    clearChallenge();
    setError("");
    setMessage("");
  }

  async function sendCode() {
    const targetEmail = emailRef.current.trim();
    if (!consent || !validEmail(targetEmail) || Date.now() < cooldownRef.current || user || session !== "ready") return;
    const token = begin("send");
    if (token === null) return;
    clearChallenge();
    const deadline = Date.now() + 60_000;
    cooldownRef.current = deadline;
    setCooldownUntil(deadline);
    setNow(Date.now());
    try {
      const client = await ensureClient();
      if (!current(token)) return;
      const received = await client.sendCode(targetEmail);
      if (!current(token) || emailRef.current.trim() !== targetEmail) return;
      // A challenge cannot be silently reused for a different email address.
      if (received.email.trim().toLowerCase() !== targetEmail.toLowerCase()) {
        setError("验证码对应的邮箱不一致，请稍后重新发送。");
        return;
      }
      challengeRef.current = received;
      setChallenge(received);
      setMessage("验证码已发送，请查看收件箱或垃圾邮件。关闭此窗口不会取消本次验证码。");
      if (openRef.current) window.requestAnimationFrame(() => {
        if (openRef.current && current(token)) codeInputRef.current?.focus({ preventScroll: true });
      });
    } catch (cause) {
      if (current(token)) setError(emailAuthError(cause));
    } finally {
      finish(token);
    }
  }

  async function verifyCode() {
    const pendingChallenge = challengeRef.current;
    if (!pendingChallenge || !consent || !/^\d{6}$/.test(code) || pendingChallenge.email.trim().toLowerCase() !== emailRef.current.trim().toLowerCase()) return;
    const token = begin("verify");
    if (token === null) return;
    const submittedCode = code;
    try {
      const verifiedUser = await pendingChallenge.verify(submittedCode);
      if (!current(token)) return;
      setUser(verifiedUser);
      setSession("ready");
      clearChallenge();
      setMessage("邮箱已验证。学习记录仍保存在本浏览器。");
    } catch (cause) {
      if (current(token)) setError(emailAuthError(cause));
    } finally {
      finish(token);
    }
  }

  async function signOut() {
    const token = begin("signout");
    if (token === null) return;
    clearChallenge();
    try {
      const client = await ensureClient();
      if (!current(token)) return;
      await client.signOut();
      if (!current(token)) return;
      setUser(null);
      setSession("ready");
      emailRef.current = "";
      setEmail("");
      setConsent(false);
      setMessage("已退出邮箱登录。学习进度和笔记没有删除，可继续学习。");
    } catch (cause) {
      if (current(token)) setError(`退出未完成。${emailAuthError(cause)}`);
    } finally {
      finish(token);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (challenge) void verifyCode();
    else void sendCode();
  }

  const seconds = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const canSend = !busy && consent && validEmail(email.trim()) && seconds === 0;
  const lockedEmail = busy === "verify" || busy === "signout";

  return <div className="email-account">
    <button className="email-account-trigger" ref={triggerRef} type="button" onClick={showDialog} aria-haspopup="dialog" aria-expanded={open} aria-controls={`${id}-dialog`}>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
      <span>{user ? "我的账号" : "邮箱登录"}</span>
    </button>
    <dialog ref={dialogRef} id={`${id}-dialog`} className="email-account-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-privacy`} onClose={closed} onCancel={() => { openRef.current = false; }}>
      <div className="email-account-content">
        <div className="email-account-heading"><div><p className="email-account-kicker">文言小径 · 账号</p><h2 id={`${id}-title`} ref={headingRef} tabIndex={-1}>{user ? "读书有迹，安心继续。" : "以邮箱，留一个书房入口。"}</h2></div><button className="email-account-close" type="button" aria-label="关闭邮箱账号窗口，返回学习" onClick={() => dialogRef.current?.close()}><span aria-hidden="true">×</span></button></div>
        <p id={`${id}-privacy`} className="email-account-privacy">登录目前仅验证邮箱。学习记录仍在本浏览器，<strong>不跨设备同步，也不按账号隔离</strong>。退出不会清除学习笔记；共用设备的下一位使用者仍可能看到这些记录。</p>

        {!emailAuthConfigured ? <section className="email-account-unavailable"><span aria-hidden="true">笺</span><h3>邮箱登录尚未开通</h3><p>网站还未完成认证服务配置。你可以继续以游客身份使用全部学习功能，不需要等待登录。</p></section> : <>
          {(session === "idle" || session === "loading") && <p className="email-account-wait" role="status">正在确认本浏览器的登录状态…</p>}
          {session === "failed" && <div className="email-account-session-error"><p>未把会话检查失败当成退出，也不会覆盖你已有的登录状态。可以重试，或先关闭窗口继续学习。</p><button type="button" className="email-account-secondary" disabled={!!busy} onClick={() => void restoreSession()}>重试会话检查</button></div>}
          {session === "ready" && user && <section className="email-account-signed-in"><span className="email-account-seal" aria-hidden="true">已验</span><p>已验证的邮箱</p><strong>{maskEmail(user.email)}</strong><p className="email-account-account-note">这不是学习进度的云端备份。切换设备前，请在“我的学习”中手动导出记录。</p><button type="button" className="email-account-secondary" disabled={!!busy} onClick={() => void signOut()}>{busy === "signout" ? "正在退出…" : "退出邮箱登录"}</button></section>}
          {session === "ready" && !user && <form className="email-account-form" onSubmit={submit}>
            <label className="email-account-label" htmlFor={`${id}-email`}>邮箱地址</label>
            <input id={`${id}-email`} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} value={email} disabled={lockedEmail} onChange={event => changeEmail(event.target.value)} placeholder="yourname@example.com" required aria-describedby={`${id}-email-help`} />
            <p className="email-account-field-help" id={`${id}-email-help`}>{challenge ? `本次验证码仅用于 ${maskEmail(challenge.email)}。修改邮箱后须重新发送。` : "请输入你能接收邮件的邮箱，无需设置密码。"}</p>
            <label className="email-account-consent"><input type="checkbox" checked={consent} disabled={lockedEmail} onChange={event => setConsent(event.target.checked)} /><span>我了解并同意：邮箱将交给腾讯云认证服务用于发送验证码；首次验证将自动注册，登录会话保存在本浏览器。</span></label>
            {challenge && <div className="email-account-code"><label className="email-account-label" htmlFor={`${id}-code`}>6 位邮件验证码</label><input ref={codeInputRef} id={`${id}-code`} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} disabled={!!busy} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="输入 6 位数字" required /><button className="email-account-primary" type="submit" disabled={!!busy || !consent || !/^\d{6}$/.test(code)}>{busy === "verify" ? "正在验证…" : "验证并登录"}</button></div>}
            {!challenge && <button className="email-account-primary" type="submit" disabled={!canSend}>{busy === "send" ? "正在发送验证码…" : seconds > 0 ? `${seconds} 秒后可发送` : "发送验证码"}</button>}
            {challenge && <div className="email-account-resend"><span>没收到？请先查看垃圾邮件。</span><button type="button" disabled={!canSend} onClick={() => void sendCode()}>{busy === "send" ? "正在发送…" : seconds > 0 ? `${seconds} 秒后重发` : "重新发送验证码"}</button></div>}
          </form>}
        </>}
        {error && <p className="email-account-error" role="alert">{error}</p>}
        <p className="email-account-message" role="status" aria-live="polite" aria-atomic="true">{message}</p>
        <div className="email-account-footer"><button type="button" onClick={() => dialogRef.current?.close()}>{user ? "返回学习" : "暂不登录，继续学习"}<span aria-hidden="true"> →</span></button><small>无需登录，也可以读文、做题与复习。</small></div>
      </div>
    </dialog>
  </div>;
}
