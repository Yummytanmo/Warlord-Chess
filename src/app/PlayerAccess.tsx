import { useEffect, useRef, useState } from 'react';
import { Check, Copy, KeyRound, LogOut, MessageCircle, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import type { LoginMode } from '@/lib/player';
import { createRecoveryCode, recoverPlayer, refreshProfile, startWeChat, switchToGuest, usePlayer } from '@/store/playerStore';

type View = 'backup' | 'recover' | 'wechat' | 'logout';
const submitLabel = { backup: '确认生成', recover: '确认恢复', wechat: '前往微信授权', logout: '确认退出' };
const hints = {
  unavailable: '微信登录暂未开放',
  openInWeChat: '请在微信内打开游戏登录',
  openInBrowser: '请用电脑浏览器扫码登录',
};

export function PlayerAccess({ unsaved }: { unsaved: boolean }) {
  const { name, wechat, backedUp, syncing, persistent, progress } = usePlayer();
  const [mode, setMode] = useState<LoginMode>();
  const [view, setView] = useState<View>();
  const [input, setInput] = useState('');
  const [generated, setGenerated] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const output = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    void refreshProfile().then(next => { if (active) setMode(next); })
      .catch(() => { if (active) setMode(undefined); });
    return () => { active = false; };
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
      if (view === 'wechat') await startWeChat();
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
  const canLogin = mode === 'qr' || mode === 'inApp';
  const label = wechat ? '微信已绑定' : backedUp ? '已设恢复码' : '游客档案';
  return <section className="player-access" aria-label="档案管理">
    <div className="access-summary">
      <strong>{label}</strong>
      {!view && (wechat || backedUp ?
        <button onClick={() => open('logout')}><LogOut />切换游客</button> :
        !canLogin && <small>{mode ? hints[mode] : '本机游玩'}</small>)}
    </div>
    {!view ? <div className="access-options">
      {!wechat && canLogin && <button className="wechat-login" onClick={() => open('wechat')}>
        <MessageCircle />微信登录</button>}
      <button onClick={() => open('backup')}><KeyRound />{backedUp ? '更换恢复码' : '生成恢复码'}</button>
      <button onClick={() => open('recover')}><RotateCcw />恢复档案</button>
    </div> : generated ? <>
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
      {view === 'wechat' && <p>首次登录将绑定「{name}」。如果微信已有档案，将直接使用原档案，不合并游客成绩。
        {!backedUp && Object.keys(progress).length > 0 && '建议先生成恢复码。'}</p>}
      {view === 'logout' && <p>退出「{name}」并创建新游客。以后可凭{wechat ? '同一微信' : '已保存的恢复码'}找回当前档案。</p>}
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
