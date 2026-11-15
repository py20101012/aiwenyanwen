const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// All providers, timers and browser objects are fakes. Never initialize a live
// SDK or send mail from this script. This is not browser/native-dialog QA.
const root = path.resolve(__dirname, '..');
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
const compiled = new Map();
function load(relative, replacements = {}) {
  const filename = path.join(root, relative);
  if (!compiled.has(relative)) compiled.set(relative, ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions }).outputText);
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const requireFromFile = Module.createRequire(filename);
  loaded.require = request => {
    if (Object.hasOwn(replacements, request)) return replacements[request];
    if (request.endsWith('.css')) return {};
    if (request.startsWith('@cloudbase/')) throw new Error('Live CloudBase SDK is forbidden in authentication tests');
    return requireFromFile(request);
  };
  loaded._compile(compiled.get(relative), filename);
  return loaded.exports;
}
const adapter = load('lib/email-auth.ts');
const { validEmail, maskEmail, emailAuthError, createEmailAuthClient } = adapter;
const userA = { id: 'fixture-a', email: 'alice@example.com' };
const userB = { id: 'fixture-b', email: 'bob@example.net' };
const ok = data => ({ data, error: null });
const denied = code => ({ data: {}, error: { code, message: 'PRIVATE_EMAIL_OR_SERVICE_DETAIL' } });
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const failures = [];
let checks = 0;
async function check(name, action) {
  try { await action(); checks++; }
  catch (error) { failures.push({ name, error }); console.error(`FAIL ${name}: ${error.message}`); }
}

function provider(overrides = {}) {
  const calls = { session: 0, user: [], send: [], verify: [], signout: 0, subscribed: 0, unsubscribed: 0 };
  let listener;
  const auth = {
    async getSession() { calls.session++; return ok({ session: null }); },
    async getUser(force) { calls.user.push(force); return ok({ user: userA }); },
    onAuthStateChange(callback) { calls.subscribed++; listener = callback; return { data: { subscription: { unsubscribe() { calls.unsubscribed++; listener = undefined; } } } }; },
    async signInWithOtp(request) {
      calls.send.push(request);
      return ok({ verifyOtp: async input => { calls.verify.push(input); return ok({ user: userA, session: { user: userA } }); } });
    },
    async signOut() { calls.signout++; return ok({}); },
    ...overrides,
  };
  return { auth, calls, emit(event, session) { listener?.(event, session); } };
}

function treeNodes(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(treeNodes);
  return typeof node === 'object' ? [node, ...treeNodes(node.props?.children)] : [];
}
const textOf = node => node === null || node === undefined || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'object' ? textOf(node.props?.children) : String(node);
let clock = Date.UTC(2026, 10, 15);
const timers = new Map();
let timerId = 0;
const frames = [];
const fakeWindow = {
  setInterval(callback) { const id = ++timerId; timers.set(id, callback); return id; },
  clearInterval(id) { timers.delete(id); },
  requestAnimationFrame(callback) { frames.push(callback); return frames.length; },
};
function fakeClient(overrides = {}) {
  const calls = { load: 0, get: 0, send: [], signout: 0, subscribe: 0, unsubscribe: 0 };
  let listener;
  const client = {
    async getUser() { calls.get++; return null; },
    subscribe(callback) { calls.subscribe++; listener = callback; return () => { calls.unsubscribe++; listener = undefined; }; },
    async sendCode(email) { calls.send.push(email); return { email, verify: async () => ({ id: 'fixture', email }) }; },
    async signOut() { calls.signout++; },
    ...overrides,
  };
  return { calls, client, emit(user) { listener?.(user); } };
}

function harness(fake, options = {}) {
  const slots = [], dom = new WeakMap();
  let cursor = 0, changed = false, effects = [], tree, unmounted = false;
  const depsEqual = (left, right) => left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, next => {
        assert.equal(unmounted, false, 'async callback must not set state after unmount');
        const value = typeof next === 'function' ? next(slots[index].value) : next;
        if (!Object.is(value, slots[index].value)) { slots[index].value = value; changed = true; }
      }];
    },
    useRef(initial) { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; },
    useId() { const index = cursor++; if (!slots[index]) slots[index] = { id: `email-test-${index}` }; return slots[index].id; },
    useEffect(effect, deps) {
      const index = cursor++, previous = slots[index];
      if (!previous || !depsEqual(previous.deps, deps)) {
        slots[index] = { deps, cleanup: previous?.cleanup };
        effects.push(() => { slots[index].cleanup?.(); slots[index].cleanup = effect(); });
      }
    },
  };
  const authExports = { ...adapter, emailAuthConfigured: options.configured !== false,
    getEmailAuthClient: async () => { fake.calls.load++; return options.load ? options.load() : fake.client; } };
  const Component = load('app/email-account.tsx', { react: hooks, '../lib/email-auth': authExports }).default;
  function attachRefs() {
    for (const node of treeNodes(tree)) {
      const ref = node.props?.ref;
      if (!ref || typeof ref !== 'object') continue;
      let element = dom.get(ref);
      if (!element) {
        element = { open: false, focused: 0, focus() { this.focused++; }, showModal() { this.open = true; }, close() { this.open = false; this.props.onClose?.(); } };
        dom.set(ref, element); ref.current = element;
      }
      element.props = node.props;
    }
  }
  const api = {
    render() {
      if (unmounted) return tree;
      let turns = 0;
      do {
        assert.ok(++turns < 25, 'authentication component must settle without an effect loop');
        cursor = 0; changed = false; effects = []; tree = Component(); attachRefs();
        for (const effect of effects) effect();
      } while (changed);
      return tree;
    },
    all(predicate) { return treeNodes(tree).filter(predicate); },
    find(predicate) { return treeNodes(tree).find(predicate); },
    button(label) { return api.find(node => node.type === 'button' && textOf(node).includes(label)); },
    click(label) { const button = api.button(label); assert.ok(button, `missing button: ${label}`); assert.notEqual(button.props.disabled, true, `disabled button: ${label}`); button.props.onClick(); api.render(); },
    input(type) { return api.find(node => node.type === 'input' && node.props.type === type); },
    change(type, value) { const input = api.input(type); assert.ok(input, `missing ${type} input`); assert.notEqual(input.props.disabled, true); input.props.onChange({ target: type === 'checkbox' ? { checked: value } : { value } }); api.render(); },
    submit(count = 1) { const form = api.find(node => node.type === 'form'); assert.ok(form, 'missing login form'); for (let index = 0; index < count; index++) form.props.onSubmit({ preventDefault() {} }); api.render(); },
    dialog() { return api.find(node => node.type === 'dialog').props.ref.current; },
    close() { api.dialog().close(); api.render(); },
    has(needle) { return textOf(tree).includes(needle); },
    async flush() { for (let round = 0; round < 12; round++) { await Promise.resolve(); api.render(); } while (frames.length) frames.shift()(); api.render(); },
    async open() { api.click('邮箱登录'); await api.flush(); },
    async tick(milliseconds = 60_001) { clock += milliseconds; for (const callback of [...timers.values()]) callback(); await api.flush(); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); unmounted = true; },
  };
  api.render();
  return api;
}
async function ready(fake = fakeClient()) {
  const h = harness(fake); await h.open(); h.change('email', 'alice@example.com'); h.change('checkbox', true); return h;
}

async function main() {
  await check('email validation and masked display', async () => {
    for (const email of ['alice@example.com', ' alice+class@school.example.cn ', 'a@b.co']) assert.equal(validEmail(email), true);
    for (const email of ['', 'a', '@example.com', 'a@localhost', '.a@example.com', 'a..b@example.com', 'a b@example.com', 'a@example..com', 'a\u0000@example.com', `${'a'.repeat(65)}@example.com`]) assert.equal(validEmail(email), false, email);
    assert.equal(maskEmail('alice@example.com'), 'a***@example.com');
    assert.equal(maskEmail('not-an-email'), '邮箱账号');
  });
  await check('service error messages are sanitized', async () => {
    for (const code of ['INVALID_EMAIL', 'invalid_code', 'invalid_argument', 'code_expired', 'unauthenticated', 'invalid_credentials', 'resource_exhausted', 'max_attempts_exceeded', 'too_many_requests', 'captcha_required', 'captcha_invalid', 'permission_denied', 'unauthorized_client', 'storage_unavailable', 'unexpected_auth_response', 'login_type_disabled', 'UNIMPLEMENTED', 'auth_not_configured', 'unknown']) {
      const message = emailAuthError({ code, message: 'PRIVATE_EMAIL_OR_SERVICE_DETAIL', email: 'private@example.com', token: 'PRIVATE_TOKEN' });
      assert.ok(message.length); assert.doesNotMatch(message, /PRIVATE|private@example/);
    }
    assert.doesNotMatch(emailAuthError(new Error('PRIVATE_TOKEN')), /PRIVATE/);
    assert.doesNotMatch(emailAuthError(null), /null|undefined/);
  });
  await check('adapter never sends on initialization/read/subscription; rejects bad input', async () => {
    const p = provider(), client = createEmailAuthClient(p.auth);
    assert.equal(await client.getUser(), null);
    const stop = client.subscribe(() => {}); stop();
    assert.deepEqual(p.calls.send, []); assert.equal(p.calls.unsubscribed, 1);
    await assert.rejects(client.sendCode('not an email'), error => error.code === 'invalid_email');
    assert.deepEqual(p.calls.send, []);
  });
  await check('adapter trims input and binds each challenge to its own verifier', async () => {
    const invoked = [], sent = [];
    const p = provider({ async signInWithOtp(request) { sent.push(request); const email = request.email; return ok({ verifyOtp: async input => { invoked.push({ email, ...input }); const user = { id: email, email }; return ok({ user, session: { user } }); } }); } });
    const client = createEmailAuthClient(p.auth);
    const first = await client.sendCode(' alice@example.com '), second = await client.sendCode('bob@example.net');
    assert.equal(first.email, 'alice@example.com');
    assert.deepEqual(sent[0], { email: 'alice@example.com', options: { shouldCreateUser: true } });
    assert.equal(await first.verify(' 123456 ').then(user => user.email), first.email);
    assert.equal(await second.verify('654321').then(user => user.email), second.email);
    assert.deepEqual(invoked, [{ email: first.email, token: '123456' }, { email: second.email, token: '654321' }]);
    for (const code of ['', '12345', '1234567', 'abcdef', '１２３４５６']) await assert.rejects(first.verify(code), error => error.code === 'invalid_code');
    assert.equal(invoked.length, 2);
  });
  await check('adapter service refusal or missing verified session never succeeds', async () => {
    for (const response of [denied('permission_denied'), ok({})]) {
      const client = createEmailAuthClient(provider({ signInWithOtp: async () => response }).auth);
      await assert.rejects(client.sendCode(userA.email));
    }
    for (const response of [denied('invalid_argument'), ok({ user: userA }), ok({ session: {} }), ok({ session: { user: { ...userA, is_anonymous: true } } })]) {
      const client = createEmailAuthClient(provider({ signInWithOtp: async () => ok({ verifyOtp: async () => response }) }).auth);
      const challenge = await client.sendCode(userA.email); await assert.rejects(challenge.verify('123456'));
    }
  });
  await check('adapter session restoration, subscription and signout error semantics', async () => {
    const p = provider({ getSession: async () => ok({ session: { user: userA } }) }), client = createEmailAuthClient(p.auth);
    assert.deepEqual(await client.getUser(), userA); assert.deepEqual(p.calls.user, [true]);
    const events = [], stop = client.subscribe(user => events.push(user));
    p.emit('SIGNED_IN', { user: userA }); p.emit('TOKEN_REFRESHED', { user: userB }); p.emit('USER_UPDATED', { user: { ...userB, is_anonymous: true } }); p.emit('PASSWORD_RECOVERY', { user: userA }); p.emit('SIGNED_OUT', null);
    assert.deepEqual(events, [userA, userB, null]); stop(); p.emit('SIGNED_IN', { user: userA }); assert.equal(events.length, 3);
    assert.equal(p.calls.unsubscribed, 1);
    assert.equal(await createEmailAuthClient(provider({ getSession: async () => denied('unauthenticated') }).auth).getUser(), null);
    await assert.rejects(createEmailAuthClient(provider({ getSession: async () => denied('network') }).auth).getUser());
    await assert.rejects(createEmailAuthClient(provider({ signOut: async () => denied('network') }).auth).signOut());
  });
  await check('SDK loader is explicit, singleton, configured-only and retryable without mail', async () => {
    const savedFlag = process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN, savedEnv = process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID;
    const calls = { init: [], register: 0 }, fakeProvider = provider();
    const cloudbase = { init(options) { calls.init.push(options); return { auth: () => fakeProvider.auth }; } };
    const replacements = {
      '@cloudbase/js-sdk/app': { __esModule: true, default: cloudbase },
      '@cloudbase/js-sdk/auth': { registerAuth(value) { assert.strictEqual(value, cloudbase); calls.register++; } },
    };
    try {
      process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN = 'true'; process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID = ' test-environment ';
      const enabled = load('lib/email-auth.ts', replacements);
      assert.equal(enabled.emailAuthConfigured, true); assert.deepEqual(calls.init, []);
      const [first, second] = await Promise.all([enabled.getEmailAuthClient(), enabled.getEmailAuthClient()]);
      assert.strictEqual(first, second); assert.equal(calls.init.length, 1); assert.equal(calls.register, 1);
      assert.equal(calls.init[0].env, 'test-environment'); assert.equal(calls.init[0].auth.detectSessionInUrl, false);
      assert.equal(fakeProvider.calls.send.length, 0);
      process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN = 'false';
      const disabled = load('lib/email-auth.ts', replacements);
      await assert.rejects(disabled.getEmailAuthClient(), error => error.code === 'auth_not_configured');
      assert.equal(calls.init.length, 1);
      process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN = 'true'; process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID = ' ';
      assert.equal(load('lib/email-auth.ts', replacements).emailAuthConfigured, false);
      process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID = 'test-environment';
      let failOnce = true;
      const retryCloudbase = { init() { if (failOnce) { failOnce = false; throw new Error('fake transient initialization failure'); } return { auth: () => fakeProvider.auth }; } };
      const retryable = load('lib/email-auth.ts', {
        '@cloudbase/js-sdk/app': { __esModule: true, default: retryCloudbase }, '@cloudbase/js-sdk/auth': { registerAuth() {} },
      });
      await assert.rejects(retryable.getEmailAuthClient()); assert.ok(await retryable.getEmailAuthClient());
      assert.equal(fakeProvider.calls.send.length, 0);
    } finally {
      if (savedFlag === undefined) delete process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN; else process.env.NEXT_PUBLIC_CLOUDBASE_EMAIL_LOGIN = savedFlag;
      if (savedEnv === undefined) delete process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID; else process.env.NEXT_PUBLIC_CLOUDBASE_ENV_ID = savedEnv;
    }
  });

  await check('SSR accessible markup and configuration fallback', async () => {
    const auth = { ...adapter, emailAuthConfigured: false, getEmailAuthClient: async () => { throw new Error('must not load'); } };
    const Component = load('app/email-account.tsx', { '../lib/email-auth': auth }).default;
    const html = renderToStaticMarkup(React.createElement(Component));
    assert.match(html, /<dialog[^>]+aria-labelledby=/); assert.match(html, /aria-describedby=/);
    assert.match(html, /aria-haspopup="dialog"/); assert.match(html, /尚未开通/); assert.match(html, /不跨设备同步，也不按账号隔离/);
    assert.match(html, /暂不登录，继续学习/);
    const fake = fakeClient(), h = harness(fake, { configured: false }); await h.open();
    assert.equal(fake.calls.load, 0); assert.equal(fake.calls.send.length, 0); h.unmount();
  });
  await check('UI lazy load, consent, double submit and trimmed address', async () => {
    const send = deferred(), fake = fakeClient({ sendCode: email => { fake.calls.send.push(email); return send.promise; } });
    const h = harness(fake); await h.flush(); assert.equal(fake.calls.load, 0);
    await h.open(); assert.equal(fake.calls.load, 1); assert.equal(fake.calls.get, 1); assert.equal(fake.calls.send.length, 0);
    h.change('email', ' alice@example.com '); h.submit(); await h.flush(); assert.equal(fake.calls.send.length, 0, 'consent required');
    h.change('checkbox', true); h.submit(2); await h.flush(); assert.deepEqual(fake.calls.send, [userA.email]);
    send.resolve({ email: userA.email, verify: async () => userA }); await h.flush();
    assert.ok(h.input('text')); assert.ok(h.has('验证码已发送')); assert.ok(h.button('重发').props.disabled);
    h.unmount(); assert.equal(fake.calls.unsubscribe, 1);
  });
  await check('UI changed email invalidates a late challenge and preserves resend cooldown', async () => {
    const pending = deferred(), fake = fakeClient({ sendCode: email => { fake.calls.send.push(email); return pending.promise; } });
    const h = await ready(fake); h.submit(); await h.flush(); h.change('email', userB.email);
    pending.resolve({ email: userA.email, verify: async () => userA }); await h.flush();
    assert.equal(h.input('text'), undefined); assert.equal(h.has('验证码已发送'), false);
    h.submit(); await h.flush(); assert.equal(fake.calls.send.length, 1);
    await h.tick(); assert.equal(timers.size, 0, 'expired cooldown must not rerender forever');
    h.submit(); await h.flush(); assert.deepEqual(fake.calls.send, [userA.email, userB.email]);
    h.unmount();
  });
  await check('UI close/reopen does not resend, reopen or focus a closed window on late send', async () => {
    const pending = deferred(), fake = fakeClient({ sendCode: email => { fake.calls.send.push(email); return pending.promise; } });
    const h = await ready(fake); h.submit(); await h.flush(); h.close();
    pending.resolve({ email: userA.email, verify: async () => userA }); await h.flush();
    assert.equal(h.dialog().open, false); assert.equal(h.input('text').props.ref.current.focused, 0);
    await h.open(); assert.equal(fake.calls.send.length, 1); assert.ok(h.input('text')); assert.equal(fake.calls.subscribe, 1);
    h.change('text', '123456'); h.close(); await h.open(); assert.equal(h.input('text').props.value, '', 'code is not retained after closing');
    h.unmount();
  });
  await check('UI send/verify errors are sanitized; verification is explicit and double-submit safe', async () => {
    let verifyCalls = 0, verification = deferred();
    const fake = fakeClient({ sendCode: async email => ({ email, verify: () => { verifyCalls++; return verification.promise; } }) });
    const h = await ready(fake); h.submit(); await h.flush();
    assert.equal(verifyCalls, 0); h.change('text', 'xx12345699'); assert.equal(h.input('text').props.value, '123456');
    h.submit(2); await h.flush(); assert.equal(verifyCalls, 1);
    verification.reject({ code: 'invalid_credentials', message: 'PRIVATE_TOKEN' }); await h.flush();
    assert.ok(h.has('验证码不正确或已过期')); assert.equal(h.has('PRIVATE_TOKEN'), false); assert.ok(h.input('text'));
    verification = deferred(); h.submit(); await h.flush(); verification.resolve(userA); await h.flush();
    assert.ok(h.has('已验证的邮箱')); assert.ok(h.has(maskEmail(userA.email))); assert.equal(h.input('text'), undefined);
    h.unmount();
  });
  await check('UI failed session lookup is not invented signout and retry can recover', async () => {
    let reject = true;
    const fake = fakeClient({ getUser: async () => { fake.calls.get++; if (reject) throw new Error('PRIVATE_SERVICE'); return userA; } });
    const h = harness(fake); await h.open(); assert.ok(h.has('无法确认已有登录状态')); assert.equal(h.input('email'), undefined);
    reject = false; h.click('重试会话检查'); await h.flush(); assert.ok(h.has('已验证的邮箱')); assert.equal(fake.calls.subscribe, 1); h.unmount();
  });
  await check('UI reopening rechecks session; failed lookup preserves known account identity', async () => {
    let fail = false;
    const fake = fakeClient({ getUser: async () => { fake.calls.get++; if (fail) throw { code: 'network' }; return userA; } });
    const h = harness(fake); await h.open(); assert.equal(fake.calls.get, 1); h.close();
    fail = true; h.click('我的账号'); await h.flush();
    assert.equal(fake.calls.get, 2); assert.ok(h.button('我的账号'), 'failed lookup does not invent signout');
    assert.ok(h.has('无法确认已有登录状态')); assert.equal(h.input('email'), undefined);
    fail = false; h.click('重试会话检查'); await h.flush(); assert.ok(h.has(maskEmail(userA.email)));
    assert.equal(fake.calls.subscribe, 1); h.unmount();
  });
  await check('UI auth event outranks stale session lookup', async () => {
    const pending = deferred(), fake = fakeClient({ getUser: () => pending.promise });
    const h = harness(fake); await h.open(); fake.emit(userB); h.render(); pending.resolve(userA); await h.flush();
    assert.ok(h.has(maskEmail(userB.email))); assert.equal(h.has(maskEmail(userA.email)), false); h.unmount();
  });
  await check('UI repeated auth events and external signout outrank a pending restore', async () => {
    const pending = deferred(), fake = fakeClient({ getUser: () => { fake.calls.get++; return pending.promise; } });
    const h = harness(fake); await h.open();
    for (const user of [userA, userA, userB, userB]) { fake.emit(user); h.render(); }
    fake.emit(null); h.render(); pending.resolve(userA); await h.flush();
    assert.equal(h.has('已验证的邮箱'), false); assert.ok(h.input('email')); assert.equal(fake.calls.get, 1); assert.equal(fake.calls.subscribe, 1); h.unmount();
  });
  await check('UI reopening while send/verify is pending neither rechecks nor resends', async () => {
    const sending = deferred(), verifying = deferred(); let verifyCalls = 0;
    const fake = fakeClient({ sendCode: email => { fake.calls.send.push(email); return sending.promise; } });
    const h = await ready(fake); h.submit(); await h.flush(); h.close(); await h.open();
    assert.equal(fake.calls.get, 1); assert.equal(fake.calls.send.length, 1);
    sending.resolve({ email: userA.email, verify: () => { verifyCalls++; return verifying.promise; } }); await h.flush();
    h.change('text', '123456'); h.submit(); await h.flush(); h.close(); await h.open();
    assert.equal(fake.calls.get, 1); assert.equal(verifyCalls, 1); assert.equal(h.input('text').props.disabled, true);
    verifying.resolve(userA); await h.flush(); assert.ok(h.has('已验证的邮箱')); h.unmount();
  });
  await check('UI delayed native close event cannot undo an already reopened dialog', async () => {
    const h = await ready(); h.close(); await h.open();
    h.dialog().props.onClose(); h.render();
    assert.equal(h.dialog().open, true); assert.equal(h.button('邮箱登录').props['aria-expanded'], true); h.unmount();
  });
  await check('UI signout failure keeps verified account; successful retry does not delete progress', async () => {
    let fail = true;
    const fake = fakeClient({ getUser: async () => userA, signOut: async () => { fake.calls.signout++; if (fail) throw { code: 'network', message: 'PRIVATE_ACCOUNT' }; fake.emit(null); } });
    const h = harness(fake); await h.open(); h.click('退出邮箱登录'); await h.flush();
    assert.ok(h.has('退出未完成')); assert.ok(h.has('已验证的邮箱')); assert.equal(h.has('PRIVATE_ACCOUNT'), false);
    fail = false; h.click('退出邮箱登录'); await h.flush(); assert.ok(h.has('已退出邮箱登录')); assert.ok(h.input('email')); assert.equal(fake.calls.signout, 2); h.unmount();
  });
  await check('UI external signout outranks an older verification result', async () => {
    const pending = deferred(), fake = fakeClient({ sendCode: async email => ({ email, verify: () => pending.promise }) });
    const h = await ready(fake); h.submit(); await h.flush(); h.change('text', '123456'); h.submit(); await h.flush();
    fake.emit(null); h.render(); pending.resolve(userA); await h.flush();
    assert.equal(h.has('已验证的邮箱'), false, 'stale verification must not resurrect a signed-out user');
    assert.equal(h.input('text'), undefined, 'external signout invalidates previous challenge'); h.unmount();
  });
  await check('UI unmount releases subscription and ignores pending results', async () => {
    const pending = deferred(), fake = fakeClient({ sendCode: async () => pending.promise });
    const h = await ready(fake); h.submit(); await h.flush(); h.unmount();
    pending.resolve({ email: userA.email, verify: async () => userA }); await h.flush(); assert.equal(fake.calls.unsubscribe, 1);
  });
  await check('UI service refusal and mismatched challenge never show sent/success', async () => {
    for (const sendCode of [async () => { throw { code: 'permission_denied', message: 'PRIVATE_EMAIL' }; }, async () => ({ email: userB.email, verify: async () => userB })]) {
      const h = await ready(fakeClient({ sendCode })); h.submit(); await h.flush();
      assert.equal(h.has('验证码已发送'), false); assert.equal(h.input('text'), undefined); assert.equal(h.has('PRIVATE_EMAIL'), false); h.unmount();
    }
  });
}

// Trap storage/network access throughout adapter and component tests. A login
// module must not read/export/reset any part of the learning-progress namespace.
const previous = new Map(['window', 'localStorage', 'sessionStorage', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
const originalNow = Date.now;
const storageCalls = [];
const forbiddenStorage = new Proxy({}, { get(_target, key) { storageCalls.push(String(key)); throw new Error('Authentication UI must not directly access browser storage'); } });
Object.defineProperty(globalThis, 'window', { configurable: true, value: fakeWindow });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: forbiddenStorage });
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: forbiddenStorage });
Object.defineProperty(globalThis, 'fetch', { configurable: true, value: () => { throw new Error('Network requests are forbidden in email-auth tests'); } });
Object.defineProperty(fakeWindow, 'localStorage', { get() { throw new Error('No learning storage access'); } });
Object.defineProperty(fakeWindow, 'sessionStorage', { get() { throw new Error('No auth state in UI storage'); } });
Date.now = () => clock;
main().then(() => {
  assert.deepEqual(storageCalls, []);
  for (const relative of ['lib/email-auth.ts', 'app/email-account.tsx']) {
    const source = fs.readFileSync(path.join(root, relative), 'utf8');
    assert.doesNotMatch(source, /(?:from\s*['"][^'"]*(?:progress|content)|wenyan-path-progress|localStorage\.clear|sessionStorage\.clear)/, `${relative}: authentication must not depend on learning state`);
  }
  if (failures.length) throw new Error(`${failures.length} email-auth check(s) failed: ${failures.map(item => item.name).join('; ')}`);
  console.log(`EMAIL AUTH CHECKS PASSED: ${checks} deterministic fake-provider/component scenarios; no real SDK, email, network or learning-storage access.`);
}).catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  Date.now = originalNow;
  for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
  timers.clear(); frames.length = 0;
});
