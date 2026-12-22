import { afterEach, expect, it, vi } from 'vitest';
import { leaderboard, MemoryBoard } from '../../server/leaderboard';
import { digest } from '../../server/emailAuth';

const email = 'player@example.test';
const key = 'a'.repeat(64);
const code = '12345678';
const newPassword = 'example-only-passphrase';
const bind = { op: 'bindEmail', key, email, name: '江上客', code };
const user = { email, id: crypto.randomUUID(), email_confirmed_at: '2026-12-17T10:00:00Z' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Stub the remote service, exercising the real Supabase client and game adapter.
function mockAuth(account = user, rejectPassword = false) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  vi.stubEnv('SUPABASE_URL', 'https://auth.example.test');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const { pathname, search } = new URL(url);
    const body = JSON.parse(String(init.body || '{}'));
    const path = pathname.replace('/auth/v1/', '');
    calls.push({ path: path + search, body });
    if (path === 'otp') return Response.json({});
    if (path === 'logout') return new Response(null, { status: 204 });
    if (path === 'user') return rejectPassword ? Response.json({ msg: 'weak' }, { status: 422 }) : Response.json(account);
    if ((path === 'verify' && body.token === code) || (path === 'token' && body.password === newPassword)) {
      return Response.json({ access_token: 'test-token', refresh_token: 'refresh', token_type: 'bearer',
        expires_in: 3600, user: account });
    }
    return Response.json({ msg: 'invalid otp' }, { status: 403 });
  });
  return calls;
}

it('仅绑定可创建邮箱账号，登录和重设密码只向已有账号发码', async () => {
  const calls = mockAuth();
  const store = new MemoryBoard();
  for (const purpose of ['bind', 'login', 'password']) {
    expect(await leaderboard(store, { op: 'emailCode', key, email: email.toUpperCase(), purpose })).toEqual({ ok: true });
    expect(calls.at(-1)).toMatchObject({ path: 'otp', body: { email, create_user: purpose === 'bind' } });
  }
});

it('绑定必须验证邮箱，允许选设密码，之后通过密码或验证码找回原游客档案', async () => {
  const calls = mockAuth();
  const store = new MemoryBoard();
  expect(await leaderboard(store, { ...bind, code: undefined, newPassword })).toHaveProperty('error');
  expect(await leaderboard(store, { ...bind, newPassword: 'short' })).toHaveProperty('error');
  expect(calls).toHaveLength(0);
  const invalid = await leaderboard(store, { ...bind, code: '000000' });
  expect(invalid).toMatchObject({ error: expect.stringContaining('验证码') });
  expect(await store.profile(digest(key))).toMatchObject({ emailBound: false });
  const profile = await leaderboard(store, { ...bind, newPassword });
  expect(profile).toMatchObject({ name: bind.name, emailBound: true, key: expect.stringMatching(/^d1_/) });
  expect(calls).toContainEqual(expect.objectContaining({ path: 'verify', body: expect.objectContaining({ type: 'email', token: code }) }));
  expect(calls).toContainEqual(expect.objectContaining({ path: 'user', body: expect.objectContaining({ password: newPassword }) }));
  expect(calls.at(-1)?.path).toBe('logout?scope=local');
  for (const proof of [{ code }, { password: newPassword }]) {
    const result = await leaderboard(store, { op: 'emailLogin', key: 'b'.repeat(64), email, proof });
    expect(result).toMatchObject({ name: bind.name, emailBound: true });
    if (!('key' in result) || !('key' in profile)) throw Error('缺少设备身份');
    expect(result.key).not.toBe(profile.key);
    expect(profile.libraryId).toMatch(/^[0-9a-f]{32}$/);
    expect(result.libraryId).toBe(profile.libraryId);
    for (const secret of [email, user.id, newPassword, 'test-token']) expect(JSON.stringify(result)).not.toContain(secret);
  }
  expect(calls.some(c => c.path === 'token?grant_type=password')).toBe(true);
});

it('登录不自动绑定，其他游客不得覆盖已绑定档案或改密', async () => {
  const calls = mockAuth();
  const store = new MemoryBoard();
  const other = 'b'.repeat(64);
  expect(await leaderboard(store, { op: 'emailLogin', key, email, proof: { code } })).toHaveProperty('error');
  expect(await leaderboard(store, bind)).toMatchObject({ emailBound: true });
  expect(await leaderboard(store, { ...bind, key: other, newPassword })).toHaveProperty('error');
  const reset = { op: 'setPassword', key, email, code, newPassword };
  expect(await leaderboard(store, { ...reset, key: other })).toHaveProperty('error');
  expect(calls.some(c => c.path === 'user')).toBe(false);
  expect(await leaderboard(store, reset)).toEqual({ ok: true });
  expect(calls.filter(c => c.path === 'user')).toHaveLength(1);
});

it('拒绝未确认或地址不符的身份，设置密码失败时仍可使用已绑定的邮箱', async () => {
  const store = new MemoryBoard();
  for (const account of [{ ...user, email_confirmed_at: '' }, { ...user, email: 'other@example.test' }]) {
    mockAuth(account);
    expect(await leaderboard(store, bind)).toHaveProperty('error');
    expect(await store.emailOwner(digest('email:' + user.id))).toBeUndefined();
  }
  mockAuth(user, true);
  expect(await leaderboard(store, { ...bind, newPassword })).toMatchObject({ emailBound: true, issue: expect.any(String) });
});

it('发信服务未配置时不尝试发信，不影响游客和恢复码', async () => {
  const store = new MemoryBoard();
  vi.stubEnv('SUPABASE_URL', '');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect(await leaderboard(store, { op: 'emailCode', key, email, purpose: 'bind' }))
    .toMatchObject({ error: expect.stringContaining('游客') });
  expect(await leaderboard(store, { op: 'emailCode', key, email: 'invalid', purpose: 'bind' }))
    .toMatchObject({ error: expect.stringContaining('邮箱地址') });
  expect(await leaderboard(store, { op: 'backup', key, name: '游客' })).toHaveProperty('code');
  expect(await leaderboard(store, { op: 'profile', key })).toMatchObject({ backedUp: true, emailBound: false });
  expect(fetch).not.toHaveBeenCalled();
});
