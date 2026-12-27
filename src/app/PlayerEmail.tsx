import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { maxPasswordLength, minPasswordLength, type EmailAction } from '@/lib/player';
import { sendEmailCode, submitEmail, usePlayer } from '@/store/playerStore';

const labels = { bind: '绑定邮箱', login: '邮箱登录', password: '设置密码' };

interface EmailProps {
  initial: EmailAction;
  unsaved: boolean;
  close: () => void;
  bindOnly: boolean;
}

export function PlayerEmail({ initial, unsaved, close, bindOnly }: EmailProps) {
  const { name, persistent, syncing, backedUp, progress } = usePlayer();
  const [action, setAction] = useState(initial);
  const [passwordLogin, setPasswordLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'sending' | 'submitting'>();
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const address = useRef<HTMLInputElement>(null);
  const otp = useRef<HTMLInputElement>(null);
  const login = action === 'login';
  const disabled = !!busy || unsaved || !persistent || syncing;
  const needsCode = !login || !passwordLogin;
  const hasProgress = !backedUp && Object.keys(progress).length > 0;

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function switchMode(next: EmailAction, withPassword = false) {
    setAction(next);
    setPasswordLogin(withPassword);
    setCode('');
    setPassword('');
    setError('');
  }

  async function submit(sendOnly: boolean) {
    if (disabled || !address.current?.reportValidity()) return;
    setError('');
    setBusy(sendOnly ? 'sending' : 'submitting');
    try {
      if (sendOnly) {
        await sendEmailCode(email, action);
        setCooldown(60);
        setCode('');
        otp.current?.focus();
        toast.success('验证码已发送，请查看邮箱');
        return;
      }
      if (password && !password.trim()) return setError('密码不能全是空格。');
      const issue = await submitEmail(action, email, code, password);
      if (issue) toast('邮箱已绑定。' + issue);
      else toast.success(login ? '已登录「' + usePlayer.getState().name + '」' :
        action === 'password' ? '登录密码已更新' : '邮箱已绑定，进度已保留，获赠「赤金玄玉」棋子');
      close();
    } catch (e) {
      setError(e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '连接失败，请稍后重试。');
    } finally { setBusy(undefined); }
  }

  return <form className="email-form" onSubmit={event => { event.preventDefault(); void submit(false); }}>
    <div className="access-summary">
      <strong>{login ? passwordLogin ? '密码登录' : '验证码登录' : labels[action]}</strong>
      {action === 'bind' && !bindOnly && <button type="button" disabled={!!busy} onClick={() => switchMode('login')}>已有账号？邮箱登录</button>}
      {login && <button type="button" disabled={!!busy} onClick={() => switchMode('login', !passwordLogin)}>
        {passwordLogin ? '改用验证码登录' : '改用密码登录'}</button>}
    </div>
    {action === 'bind' && <p>验证后获赠「赤金玄玉」棋子，并保留「{name}」的进度和排名。可用验证码登录，密码选填。</p>}
    {action === 'password' && <p>请用当前档案绑定的邮箱接收验证码，再设置新密码。</p>}
    {login && <p>{hasProgress ? '登录不会合并游客成绩。建议先生成恢复码，保存当前进度。' :
      '用已绑定的邮箱找回原有昵称、进度和排名。'}切换档案后只显示该档案的本机棋谱。未绑定或备份的游客档案可能无法找回。</p>}
    <input ref={address} aria-label="邮箱地址" placeholder="邮箱地址" type="email" autoComplete="username"
      autoCapitalize="none" spellCheck={false} required maxLength={254} readOnly={!!busy} value={email}
      onChange={event => { setEmail(event.target.value); setCode(''); setError(''); }} />
    {needsCode && <div className="email-code">
      <input ref={otp} aria-label="邮箱验证码" placeholder="邮箱验证码" autoComplete="one-time-code" inputMode="numeric"
        required pattern="[0-9]{6,10}" maxLength={10} value={code} readOnly={!!busy}
        onChange={event => setCode(event.target.value.trim())} />
      <button type="button" disabled={disabled || !!cooldown} onClick={() => void submit(true)}>
        {busy === 'sending' ? '发送中…' : cooldown ? cooldown + ' 秒后重发' : '发送验证码'}</button>
    </div>}
    {(!login || passwordLogin) && <input type="password" aria-label={login ? '登录密码' : '设置登录密码'}
      placeholder={login ? '登录密码' : (action === 'bind' ? '选填密码' : '新密码') + '（至少 ' + minPasswordLength + ' 位）'}
      autoComplete={login ? 'current-password' : 'new-password'} required={action !== 'bind'}
      minLength={login ? 1 : minPasswordLength} maxLength={maxPasswordLength} readOnly={!!busy}
      value={password} onChange={event => setPassword(event.target.value)} />}
    {unsaved ? <p role="alert">请先保存昵称。</p> : error && <p role="alert">{error}</p>}
    <div className="access-options">
      <button type="button" disabled={!!busy} onClick={close}>取消</button>
      <button className="primary" disabled={disabled}>{busy === 'submitting' ? '处理中…' : login ? '登录' : action === 'bind' ? '确认绑定' : '确认设置'}</button>
    </div>
  </form>;
}
