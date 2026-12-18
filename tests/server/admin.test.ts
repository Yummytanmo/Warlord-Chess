import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { handleAdmin } from '../../server/adminApi';
import { digest } from '../../server/emailAuth';

const sql = vi.hoisted(() => vi.fn());
vi.mock('../../server/database', () => ({ databaseUrl: () => 'test', connectDatabase: () => sql }));
const email = 'admin@example.test';
const code = '12345678';
const password = 'example-only-password';
const stats = { op: 'stats', days: 7 };
const login = { op: 'login', email, code };
const auth = vi.fn();
const sessions = new Set<string>();

async function request(body: object, cookie = '', headers = {}) {
  const req = { method: 'POST', body, headers: { 'content-type': 'application/json', cookie, ...headers } };
  const res = { writeHead: vi.fn(), end: vi.fn(), setHeader: vi.fn() };
  await handleAdmin(req as unknown as IncomingMessage, res as unknown as ServerResponse);
  expect(res.writeHead.mock.calls[0][1]['Cache-Control']).toContain('no-store');
  return { status: res.writeHead.mock.calls[0][0], body: JSON.parse(res.end.mock.calls[0][0]),
    cookie: res.setHeader.mock.calls[0]?.[1] as string | undefined };
}

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', ' ADMIN@example.test ');
  vi.stubEnv('SUPABASE_URL', 'https://auth.example.test');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'test-key');
  vi.stubGlobal('fetch', auth);
  auth.mockImplementation(async (url: string, init: RequestInit) => {
    if (url.includes('/logout')) return new Response(null, { status: 204 });
    if (url.endsWith('/otp')) return Response.json({});
    const body = JSON.parse(String(init.body));
    const ok = url.endsWith('/token?grant_type=password') ? body.password === password : body.token === code;
    if (!ok) return Response.json({ msg: 'invalid otp' }, { status: 403 });
    return Response.json({ access_token: 'test-token', refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
      user: { id: 'confirmed', email, email_confirmed_at: '2026-12-17T10:00:00Z' } });
  });
  sql.mockImplementation(async (parts: TemplateStringsArray, value: string) => {
    const query = parts.join('?');
    if (query.includes('insert into')) sessions.add(value);
    if (query.includes('delete from') && value) sessions.delete(value);
    if (query.includes('select 1 from') && query.includes('expires_at > now()')) return sessions.has(value) ? [{}] : [];
    if (query.includes('stats_daily')) return [{ report: { daily: [1] } }];
    return [];
  });
});
afterEach(() => {
  sessions.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it('未配置或预览环境关闭后台，拒绝跨站请求和非白名单参数', async () => {
  expect((await request(stats, '', { 'sec-fetch-site': 'same-site' })).status).toBe(403);
  expect((await request(stats, '', { 'content-type': 'text/plain' })).status).toBe(415);
  expect((await request({ ...stats, days: 365 })).status).toBe(400);
  expect((await request(stats)).status).toBe(401);
  vi.stubEnv('VERCEL_ENV', 'preview');
  expect((await request(login)).status).toBe(404);
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', '');
  expect((await request(login)).status).toBe(404);
  expect(auth).not.toHaveBeenCalled();
  expect(sql).not.toHaveBeenCalled();
});

it('只给已有管理员发码，不向其他邮箱发码或签发会话', async () => {
  const other = 'other@example.test';
  const ignored = await request({ op: 'code', email: other });
  expect((await request({ ...login, email: other })).status).toBe(401);
  expect(auth).not.toHaveBeenCalled();
  expect(await request({ op: 'code', email })).toEqual(ignored);
  expect(JSON.parse(auth.mock.calls[0][1].body)).toMatchObject({ email, create_user: false });
  expect(await request({ ...login, code: '000000' })).toMatchObject({ status: 401, cookie: undefined });
  expect(sessions.size).toBe(0);
});

it('只有验证后的会话能查询，配置变更、到期和退出后均拒绝旧凭证', async () => {
  const result = await request(login);
  expect(result.body).toEqual({});
  expect(result.cookie).toMatch(/^__Host-wc-admin=[a-f0-9]{64}; Max-Age=1800; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
  const cookie = result.cookie!.split(';')[0];
  expect(sessions).toEqual(new Set([digest('admin:' + email + ':' + cookie.split('=')[1])]));
  expect((await request(stats, cookie)).body).toEqual({ daily: [1] });
  vi.stubEnv('ADMIN_EMAIL', 'new@example.test');
  expect((await request(stats, cookie)).status).toBe(401);
  vi.stubEnv('ADMIN_EMAIL', email);
  expect((await request({ op: 'logout' }, cookie)).cookie).toContain('Max-Age=0');
  expect(sessions.size).toBe(0);
  expect((await request(stats, cookie)).status).toBe(401);
  const expired = (await request(login)).cookie!;
  sessions.clear();
  expect((await request(stats, expired)).status).toBe(401);
});

it('管理员密码登录须通过验证，拒绝混合凭据、无效时长和未授权邮箱', async () => {
  const credentials = { op: 'login', email, password };
  for (const invalid of [{ code }, { remember: 'true' }, { seconds: 9999999 }, { password: '' }]) {
    expect((await request({ ...credentials, ...invalid })).status).toBe(400);
  }
  expect((await request({ ...credentials, email: 'guest@example.test' })).status).toBe(401);
  expect(auth).not.toHaveBeenCalled();
  expect(await request({ ...credentials, password: 'wrong' })).toMatchObject({ status: 401, cookie: undefined });
  expect(sessions.size).toBe(0);
  const result = await request(credentials);
  expect(result.cookie).toContain('Max-Age=1800;');
  expect(sql.mock.calls.at(-1)?.[2]).toBe(1800);
  expect(result.body).toEqual({});
});

it.each([{ password }, { code }])('记住登录时两端均保留 30 天，重新登录轮换凭证，退出后失效', async proof => {
  const body = { op: 'login', email, remember: true, ...proof };
  const first = await request(body);
  expect(first.cookie).toMatch(/^__Host-wc-admin=[a-f0-9]{64}; Max-Age=2592000; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
  expect(sql.mock.calls.at(-1)?.[2]).toBe(2592000);
  const oldCookie = first.cookie!.split(';')[0];
  const second = await request(body, oldCookie);
  const cookie = second.cookie!.split(';')[0];
  expect(cookie).not.toBe(oldCookie);
  expect((await request(stats, oldCookie)).status).toBe(401);
  expect((await request(stats, cookie)).status).toBe(200);
  expect((await request({ op: 'logout' }, cookie)).cookie).toContain('Max-Age=0;');
  expect((await request(stats, cookie)).status).toBe(401);
});
