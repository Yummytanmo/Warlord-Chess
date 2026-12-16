import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { LoginMode } from '../src/lib/player.js';

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export interface WeChatLogin {
  mode: LoginMode;
  start?(key: string): string;
  finish?(key: string, state: string, code: string): Promise<string[] | undefined>;
}

interface App { id: string; secret: string }
function app(id?: string, secret?: string): App | undefined {
  return id && secret ? { id, secret } : undefined;
}

// Only the server talks to WeChat's token endpoint. Do not log its URL or response.
async function wechatRequest(path: string, params: Record<string, string>) {
  const url = new URL(path, 'https://api.weixin.qq.com/');
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(6000) });
  if (!response.ok) return;
  const data = await response.json();
  return data && !data.errcode ? data : undefined;
}

export function wechatLogin(origin: string | undefined, userAgent = '', env = process.env): WeChatLogin {
  if (!origin || origin !== env.WECHAT_ORIGIN || !/^https:\/\/[a-z0-9.-]+$/i.test(origin)) {
    return { mode: 'unavailable' };
  }
  const website = app(env.WECHAT_WEB_APP_ID, env.WECHAT_WEB_APP_SECRET);
  const official = app(env.WECHAT_OA_APP_ID, env.WECHAT_OA_APP_SECRET);
  const inside = /MicroMessenger/i.test(userAgent);
  const current = inside ? official : website;
  if (!current) return { mode: website ? 'openInBrowser' : official ? 'openInWeChat' : 'unavailable' };
  const both = !!website && !!official;
  const scope = inside ? (both ? 'snsapi_userinfo' : 'snsapi_base') : 'snsapi_login';
  const { id, secret } = current;
  // The original browser alone holds the high-entropy player key. Bind state to
  // that key, the selected application, the configured origin, and a short lifetime.
  function sign(key: string, nonce: string) {
    return createHmac('sha256', secret)
      .update([origin, id, key, nonce].join('|')).digest('hex');
  }
  return {
    mode: inside ? 'inApp' : 'qr',
    start(key) {
      const nonce = 'wc' + Date.now().toString(36).padStart(10, '0') + randomBytes(12).toString('hex');
      const url = new URL(inside ? 'https://open.weixin.qq.com/connect/oauth2/authorize' : 'https://open.weixin.qq.com/connect/qrconnect');
      url.search = new URLSearchParams({ appid: id, redirect_uri: origin + '/',
        response_type: 'code', scope, state: nonce + sign(key, nonce) }).toString();
      url.hash = 'wechat_redirect';
      return url.href;
    },
    async finish(key, state, code) {
      if (!/^wc[a-z0-9]{10}[a-f0-9]{88}$/.test(state)) return;
      const age = Date.now() - parseInt(state.slice(2, 12), 36);
      if (age < 0 || age > 600_000 ||
          !timingSafeEqual(Buffer.from(state.slice(36)), Buffer.from(sign(key, state.slice(0, 36))))) return;
      const tokens = await wechatRequest('sns/oauth2/access_token', {
        appid: id, secret, code, grant_type: 'authorization_code',
      });
      if (!tokens || typeof tokens.openid !== 'string' || !tokens.openid || !tokens.access_token) return;
      let union = tokens.unionid;
      if (both && !union) {
        const info = await wechatRequest('sns/userinfo', { access_token: tokens.access_token, openid: tokens.openid });
        if (info?.openid === tokens.openid) union = info.unionid;
      }
      // Preserve application-specific accounts when a second provider is enabled.
      const claims = [digest('openid:' + id + ':' + tokens.openid)];
      if (typeof union === 'string' && union) claims.push(digest('unionid:' + union));
      else if (both) return;
      return claims;
    },
  };
}
