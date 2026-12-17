import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Crown, RefreshCw, Trophy, UserRound, X } from 'lucide-react';
import { cleanName, heroStages, allStages, type Ranking } from '@/lib/ai/campaign';
import { getAllHeroes } from '@/lib/heroes';
import { loadRanking, renamePlayer, syncPlayer, usePlayer } from '@/store/playerStore';
import { Portrait } from '@/components/game/Portrait';
import { PlayerAccess } from './PlayerAccess';
import './campaign.css';

function Profile({ startBinding, bindOnly }: { startBinding: boolean; bindOnly: boolean }) {
  const { name, persistent, syncing, pending, error, progress } = usePlayer();
  const [edited, setDraft] = useState<string>();
  const draft = edited ?? name;
  const [saved, setSaved] = useState(false);
  const total = allStages().length;
  const cleared = Object.keys(progress).length;
  return <>
    <form className="profile-edit" onSubmit={event => {
      event.preventDefault();
      renamePlayer(draft);
      setDraft(undefined);
      setSaved(true);
    }}>
      <label htmlFor="player-name">公开昵称</label>
      <input id="player-name" maxLength={24} value={draft} autoComplete="off"
        onChange={event => { setDraft(event.target.value); setSaved(false); }} />
      <button className="primary" disabled={!cleanName(draft) || name === draft}>保存</button>
    </form>
    <p className="profile-note" role="status">{saved ? '昵称已保存。' : ''}最多 12 个字，在联机房间和闯关榜展示。</p>
    <PlayerAccess unsaved={draft !== name} bindOnly={bindOnly} startBinding={startBinding} />
    <div className="profile-total">
      <div><b>闯关进度</b><span>{cleared} / {total} 关</span></div>
      <progress aria-label="闯关进度" max={total} value={cleared} />
    </div>
    <div className="hero-totals">
      {getAllHeroes().map(hero => {
        const route = heroStages(hero.id);
        const wins = route.filter(s => progress[s.key]).length;
        return <div key={hero.id}><Portrait hero={hero} /><b>{hero.name}</b>
          <span>{wins === route.length ? '已通关' : wins + ' / ' + route.length}</span>
        </div>;
      })}
    </div>
    {!persistent && <p className="profile-note">当前浏览器无法保存身份，关闭页面后进度可能丢失。</p>}
    {syncing ? <p role="status">正在同步…</p> : (pending.length > 0 || error) &&
      <button className="sync-retry" onClick={() => void syncPlayer()}><RefreshCw size={15} />有记录待同步，点击重试</button>}
  </>;
}

function Leaderboard() {
  const [scope, setScope] = useState('');
  const [version, setVersion] = useState(0);
  const [board, setBoard] = useState<Ranking | null>();
  const { name, progress, pending, error } = usePlayer();
  useEffect(() => {
    let active = true;
    setBoard(undefined);
    void loadRanking(scope || undefined).then(result => {
      if (active) setBoard(result);
    }).catch(() => { if (active) setBoard(null); });
    return () => { active = false; };
  }, [scope, version]);
  const group = scope ? heroStages(scope) : allStages();
  const clears = group.filter(s => progress[s.key]);
  const offline = board === null;
  return <>
    <div className="rank-filter">
      <label>查看榜单<select aria-label="查看榜单" value={scope} onChange={e => setScope(e.target.value)}>
        <option value="">全武将总榜</option>
        {getAllHeroes().map(hero => <option key={hero.id} value={hero.id}>{hero.name}榜</option>)}
      </select></label>
      <button onClick={() => setVersion(v => v + 1)} disabled={board === undefined} aria-label="刷新排行榜"><RefreshCw size={16} />刷新</button>
    </div>
    <div className="my-rank">
      <Trophy size={26} aria-hidden />
      <span><strong>{name}</strong><small>{offline ? '本机记录' : board ? '共 ' + board.total + ' 人上榜' : '读取中…'}</small></span>
      <span><b>{clears.length} / {group.length}</b><small>已过关</small></span>
      <span><b>{board?.me ? '第 ' + board.me.rank + ' 名' : board ? '未上榜' : '—'}</b><small>我的排名</small></span>
    </div>
    <p className="rank-rule">先比通关数，再比各关最少步数之和，仍相同则先达成者在前。展示前 50 名。</p>
    {offline ? <p className="rank-empty" role="status">暂时无法连接排行榜，进度保留在本机。<br />联网后刷新即可重试。</p>
      : board && <>
        {(pending.length > 0 || error) && <p role="status">有记录待同步，刷新重试。</p>}
        {board.rows.length ? <table className="rank-table">
          <thead><tr><th>名次</th><th>玩家</th><th>通关</th><th>总步数</th></tr></thead>
          <tbody>{board.rows.map(row => <tr key={row.rank} data-mine={row.mine}>
            <td>{row.rank === 1 ? <Crown aria-label="第一名" size={20} /> : row.rank}</td>
            <td>{row.name}{row.mine && <small>我</small>}</td>
            <td>{row.count}</td><td>{row.steps}</td>
          </tr>)}</tbody>
        </table> : <p className="rank-empty">还没有人上榜，去赢下第一关吧！</p>}
      </>}
  </>;
}

export function PlayerPanel({ profile = false, result = false, bindOnly = false }: {
  profile?: boolean; result?: boolean; bindOnly?: boolean;
}) {
  const name = usePlayer(state => state.name);
  const identity = usePlayer(state => state.key);
  const suggestBinding = usePlayer(s => s.firstWin && !s.backedUp && !s.emailBound && s.persistent);
  const [showProfile, setShowProfile] = useState(profile);
  const [startBinding, setStartBinding] = useState(false);
  return (
    <Dialog.Root onOpenChange={open => { if (!open) { setShowProfile(profile); setStartBinding(false); } }}>
      {profile ? <Dialog.Trigger className="notice-toggle player-trigger" aria-label="玩家档案">
        <UserRound size={16} /><span>{name}</span>
      </Dialog.Trigger> : <Dialog.Trigger className="rank-trigger"><Trophy size={17} />闯关榜</Dialog.Trigger>}
      {result && suggestBinding && <div className="save-prompt">
        <Dialog.Trigger onClick={() => { setShowProfile(true); setStartBinding(true); }}>绑定邮箱</Dialog.Trigger>
        ，换设备也能找回进度和排名
      </div>}
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade player-shade" />
        <Dialog.Content className="sheet paper player-sheet">
          <header>
            <Dialog.Title className="brush">{showProfile ? '玩家档案' : '闯关榜'}</Dialog.Title>
            <Dialog.Description className="sr-only">本机玩家身份、个人通关进度与全服排名</Dialog.Description>
            <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
          </header>
          <div className="mode-tabs">
            <button aria-pressed={showProfile} onClick={() => setShowProfile(true)}><UserRound size={16} />我的档案</button>
            <button aria-pressed={!showProfile} onClick={() => { setShowProfile(false); setStartBinding(false); }}><Trophy size={16} />排行榜</button>
          </div>
          <div className="sheet-body" key={String(showProfile)}>{showProfile ?
            <Profile key={identity} startBinding={startBinding} bindOnly={bindOnly} /> : <Leaderboard />}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
