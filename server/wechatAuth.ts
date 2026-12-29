import { digest } from './emailAuth.js';

// The only client input to code2Session is a short-lived wx.login code.
// Do not forward the response, request URL, or provider errors to logs or clients.
export async function verifyWechat(code: string) {
  const appid = process.env.WX_APP_ID?.trim();
  const secret = process.env.WX_APP_SECRET?.trim();
  if (!appid || !secret) return { error: '服务端尚未启用微信登录，可先使用邮箱登录。' };
  const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
  url.search = new URLSearchParams({ appid, secret, js_code: code, grant_type: 'authorization_code' }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'error', cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      if (data?.errcode === 40029) return { error: '微信凭证失效，请再次点击登录。' };
      if (data?.errcode === 45011) return { error: '微信登录次数过多，请稍后再试。' };
      if (data && (data.errcode === undefined || data.errcode === 0) &&
          typeof data.openid === 'string' && data.openid.trim() &&
          typeof data.session_key === 'string' && data.session_key) {
        return { hash: digest('wechat:' + appid + ':' + data.openid) };
      }
    }
  } catch {
    // The underlying network error can include the AppSecret.
  }
  return { error: '微信登录失败，请稍后再试。' };
}
