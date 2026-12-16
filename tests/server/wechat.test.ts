import { afterEach, expect, it, vi } from 'vitest';
import { wechatLogin } from '../../server/wechat';

const origin = 'https://game.example.com';
const env = { WECHAT_ORIGIN: origin, WECHAT_WEB_APP_ID: 'test-web', WECHAT_WEB_APP_SECRET: 'test-secret' };
const both = { ...env, WECHAT_OA_APP_ID: 'test-h5', WECHAT_OA_APP_SECRET: 'test-oa-secret' };
const key = 'a'.repeat(64);

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('按来源和浏览器选择微信授权方式，未配置或来源不符时关闭登录', () => {
  expect(wechatLogin(origin, '', {}).mode).toBe('unavailable');
  expect(wechatLogin('https://other.example.com', '', env).start).toBeUndefined();
  expect(wechatLogin(origin, 'MicroMessenger', env).mode).toBe('openInBrowser');
  const oa = { WECHAT_ORIGIN: origin, WECHAT_OA_APP_ID: 'oa', WECHAT_OA_APP_SECRET: 'secret' };
  expect(wechatLogin(origin, '', oa).mode).toBe('openInWeChat');
  const url = new URL(wechatLogin(origin, 'MicroMessenger', oa).start!(key));
  expect(url.pathname).toBe('/connect/oauth2/authorize');
  expect(url.searchParams.get('scope')).toBe('snsapi_base');
});

it('绑定原设备和回调地址，拒绝过期或不匹配的授权，不向浏览器返回微信凭证', async () => {
  vi.useFakeTimers();
  const provider = wechatLogin(origin, '', env);
  const url = new URL(provider.start!(key));
  expect(url.origin + url.pathname).toBe('https://open.weixin.qq.com/connect/qrconnect');
  expect(url.searchParams.get('redirect_uri')).toBe(origin + '/');
  expect(url.searchParams.get('scope')).toBe('snsapi_login');
  expect(url.href).not.toContain(key);
  expect(url.href).not.toContain(env.WECHAT_WEB_APP_SECRET);
  const state = url.searchParams.get('state')!;
  const request = vi.fn().mockResolvedValue(Response.json({ access_token: 'token', openid: 'private-openid' }));
  vi.stubGlobal('fetch', request);
  expect(await provider.finish!('other', state, 'code')).toBeUndefined();
  expect(await provider.finish!(key, state.slice(1), 'code')).toBeUndefined();
  expect(request).not.toHaveBeenCalled();
  const result = await provider.finish!(key, state, 'code');
  expect(result).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)]);
  expect(request.mock.calls[0][0].host).toBe('api.weixin.qq.com');
  vi.advanceTimersByTime(601_000);
  expect(await provider.finish!(key, state, 'code')).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(1);
});

it('双入口用 UnionID 关联，缺少一致身份时不新建第二个账号', async () => {
  const provider = wechatLogin(origin, 'MicroMessenger', both);
  const auth = new URL(provider.start!(key));
  expect(auth.searchParams.get('scope')).toBe('snsapi_userinfo');
  const state = auth.searchParams.get('state')!;
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ errcode: 40029 }))
    .mockResolvedValueOnce(Response.json({ access_token: 'token', openid: 'test' }))
    .mockResolvedValueOnce(Response.json({ openid: 'test' }))
    .mockResolvedValueOnce(Response.json({ access_token: 'token', openid: 'test' }))
    .mockResolvedValueOnce(Response.json({ openid: 'test', unionid: 'shared' })));
  expect(await provider.finish!(key, state, 'invalid')).toBeUndefined();
  expect(await provider.finish!(key, state, 'no-union')).toBeUndefined();
  expect(await provider.finish!(key, state, 'ok')).toHaveLength(2);
});
