import { AuthClient, type AuthError } from '@supabase/auth-js';
import { createHash } from 'node:crypto';

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

// Each request gets its own short-lived session. The game only keeps a digest
// of the verified Supabase user id, never an email address or a password.
function client() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  return new AuthClient({
    url: url.replace(/\/$/, '') + '/auth/v1', headers: { apikey: key },
    autoRefreshToken: false, persistSession: false, detectSessionInUrl: false,
    fetch: (input, init) => fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(6000) }),
  });
}

const unavailable = { error: '邮箱服务暂不可用，请稍后重试或继续使用游客档案。' };

function explain(error: AuthError, fallback: string) {
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') return '操作过于频繁，请稍后再试。';
  if (error.code === 'email_address_not_authorized') return '发信服务尚未对外开放，请先使用游客或恢复码。';
  if (error.code === 'email_address_invalid') return '请检查邮箱地址。';
  if (error.code === 'weak_password') return '密码强度不足，请使用更长的密码。';
  if (error.code === 'same_password') return '新密码不能与当前密码相同。';
  return fallback;
}

export async function sendEmailCode(email: string, create: boolean) {
  const auth = client();
  if (!auth) return unavailable;
  const { error } = await auth.signInWithOtp({ email, options: { shouldCreateUser: create } });
  return error ? { error: explain(error, '验证码发送失败，请核对邮箱及登录方式。') } : { ok: true };
}

type Verified = { digest: string; setPassword(password: string): Promise<string | undefined> };

export async function withVerifiedEmail<T>(
  email: string, proof: { code: string } | { password: string }, run: (verified: Verified) => Promise<T>,
) {
  const auth = client();
  if (!auth) return unavailable;
  const { data, error } = 'code' in proof
    ? await auth.verifyOtp({ type: 'email', email, token: proof.code })
    : await auth.signInWithPassword({ email, password: proof.password });
  if (error) return { error: explain(error, 'code' in proof ? '验证码错误或已过期。' : '邮箱或密码不正确。') };
  if (!data.session) return unavailable;
  try {
    const { user } = data;
    if (!user?.id || !user.email_confirmed_at || user.email?.toLowerCase() !== email) {
      return { error: '请先通过邮箱验证码完成验证。' };
    }
    return await run({
      digest: digest('email:' + user.id),
      async setPassword(password) {
        const result = await auth.updateUser({ password });
        return result.error ? explain(result.error, '密码设置失败，请重新验证后再试。') : undefined;
      },
    });
  } finally {
    // The player receives a game device key only. Leave other sessions intact.
    await auth.signOut({ scope: 'local' }).catch(() => {});
  }
}
