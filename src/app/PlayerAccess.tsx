import { useEffect, useRef, useState } from 'react';
import { Check, Copy, KeyRound, LogOut, Mail, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import type { EmailAction } from '@/lib/player';
import { createRecoveryCode, recoverPlayer, refreshProfile, switchToGuest, usePlayer } from '@/store/playerStore';
import { PlayerEmail } from './PlayerEmail';

type View = 'backup' | 'recover' | 'logout' | EmailAction;
const submitLabel = { backup: '确认生成', recover: '确认恢复', logout: '确认退出' };

export function PlayerAccess({ unsaved, bindOnly, startForm }: { unsaved: boolean; bindOnly: boolean; startForm?: 'bind' | 'login' }) {
  const { name, emailBound, backedUp, syncing, persistent } = usePlayer();
  const [view, setView] = useState<View | undefined>(emailBound ? undefined : startForm);
  const [input, setInput] = useState('');
  const [generated, setGenerated] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const output = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void refreshProfile().catch(() => {});
  }, []);
  function open(next?: View) {
    setView(next);
    setInput('');
    setGenerated('');
    setError('');
    setCopied(false);
  }
  async function submit() {
    if (!view || busy || unsaved) return;
    setBusy(true);
    setError('');
    try {
      if (view === 'backup') setGenerated(await createRecoveryCode());
      if (view === 'recover') {
        await recoverPlayer(input);
        toast.success('已恢复「' + usePlayer.getState().name + '」的档案');
      }
      if (view === 'logout') {
        await switchToGuest();
        toast.success('已切换为新游客');
      }
    } catch (e) {
      setError(e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '无法连接玩家服务，请联网重试。');
    } finally { setBusy(false); }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(generated);
      setCopied(true);
      setError('');
    } catch {
      output.current?.select();
      setError('已选中恢复码，请手动复制。');
    }
  }
  const label = emailBound ? '邮箱已绑定' : backedUp ? '已设恢复码' : '游客档案';
  if (view === 'bind' || view === 'login' || view === 'password') {
    return <section className="player-access" aria-label="档案管理">
      <PlayerEmail initial={view} unsaved={unsaved} bindOnly={bindOnly} close={() => open()} />
    </section>;
  }
  return <section className="player-access" aria-label="档案管理">
    <div className="access-summary">
      <strong>{label}</strong>
      {!view && !bindOnly && (emailBound || backedUp ?
        <button onClick={() => open('logout')}><LogOut />切换游客</button> :
        <button onClick={() => open('login')}>邮箱登录</button>)}
    </div>
    {!view ? <>
      <p>{emailBound ? '换设备时，用邮箱验证码或已设置的密码登录。' :
        '游客也能上榜。绑定邮箱可跨设备找回进度和排名，也可设置登录密码。'}</p>
      <div className="access-options">
        {!emailBound && <button className="email-action" onClick={() => open('bind')}><Mail />绑定邮箱</button>}
        {emailBound && !bindOnly && <button className="email-action" onClick={() => open('password')}><KeyRound />设置密码</button>}
        <button onClick={() => open('backup')}><KeyRound />{backedUp ? '更换恢复码' : '生成恢复码'}</button>
        {!bindOnly && <button onClick={() => open('recover')}><RotateCcw />恢复档案</button>}
      </div>
    </> : generated ? <>
      <p>仅本次显示。请私下保存，拿到此码的人可使用你的档案。</p>
      <input className="backup-token" ref={output} aria-label="新恢复码" readOnly value={generated}
        onFocus={event => event.target.select()} autoComplete="off" spellCheck={false} />
      <div className="access-options">
        <button onClick={() => open()}>已保存，关闭</button>
        <button className="primary" onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? '已复制' : '复制恢复码'}</button>
      </div>
    </> : <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      {view === 'backup' && <p>用恢复码在新设备找回昵称、已同步的进度和排名。请勿发给他人。生成后旧码立即失效，已登录设备不受影响。</p>}
      {view === 'recover' && <>
        <p>将替换本机「{name}」的档案，不合并成绩。请先备份当前档案。</p>
        <input type="password" aria-label="输入恢复码" placeholder="粘贴 24 位恢复码" value={input}
          maxLength={80} onChange={event => setInput(event.target.value)} required autoComplete="off" spellCheck={false} />
      </>}
      {view === 'logout' && <p>退出「{name}」并创建新游客。以后可凭{emailBound ? '已绑定的邮箱' : '已保存的恢复码'}找回当前档案。</p>}
      {(view === 'logout' || view === 'recover') && <p>切换档案后只显示该档案的本机棋谱。未绑定或备份的游客档案可能无法找回。</p>}
      {unsaved && <p role="alert">请先保存昵称。</p>}
      <div className="access-options">
        <button type="button" disabled={busy} onClick={() => open()}>取消</button>
        <button className="primary" disabled={busy || syncing || unsaved || (!persistent && view !== 'backup')}>
          {busy ? '处理中…' : submitLabel[view]}</button>
      </div>
    </form>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
