import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronDown, Crown, Gift, LockKeyhole, Pencil, RefreshCw, Swords, Trophy, UserRound, X } from 'lucide-react';
import { allStages, cleanName, difficulties, heroStages, unlocked, type Ranking } from '@/lib/ai/campaign';
import { bosses, levels } from '@/lib/ai/settings';
import { getAllHeroes, getHeroById } from '@/lib/heroes';
import { loadRanking, renamePlayer, syncPlayer, usePlayer } from '@/store/playerStore';
import { Portrait } from '@/components/game/Portrait';
import { PlayerAccess } from './PlayerAccess';
import { Library } from './Library';
import { CaptureSummary } from './CaptureSummary';
import './campaign.css';
import './player.css';
import { GiftLabel, PieceWardrobe } from './PieceWardrobe';

function BattleSummary() {
  const record = usePlayer(s => s.battles);
  const rate = (wins: number, games: number) => games ? Math.round(100 * wins / games) + '%' : '—';
  return <details className="battle-summary">
    <summary><Swords size={18} />本机 AI 战绩<span>{record.games} 局 · 胜率 {rate(record.wins, record.games)}</span><ChevronDown size={16} /></summary>
    <p>{record.wins} 胜 {record.games - record.wins - record.draws} 负 {record.draws} 和 · 最高 {record.best} 连胜 · 霸王 {record.masterWins} 胜</p>
    <table className="rank-table">
      <thead><tr><th>擂主</th><th>交手</th><th>获胜</th><th>胜率</th></tr></thead>
      <tbody>{bosses.map(({ id }) => {
        const { games, wins } = record.rivals[id];
        return <tr key={id}><td>{getHeroById(id)!.name}</td><td>{games}</td><td>{wins}</td><td>{rate(wins, games)}</td></tr>;
      })}</tbody>
    </table>
    <p>出战次数 · {getAllHeroes().map(h => h.name + ' ' + (record.heroes[h.id] ?? 0)).join('、')}</p>
    <p className="profile-note">含自由对战和闯关，认输计负。战绩按档案保存在本机，不影响闯关榜。</p>
  </details>;
}

function CampaignProgress() {
  const progress = usePlayer(s => s.progress);
  const [selected, select] = useState<string>();
  const total = allStages().length;
  const cleared = Object.keys(progress).length;
  const hero = selected && getHeroById(selected);
  return <section className="profile-total" aria-label="武将闯关进度">
    <h3><Trophy size={19} />闯关进度<span><strong>{cleared}</strong> / {total} 关</span></h3>
    <div className="hero-totals">
      {getAllHeroes().map(h => {
        const route = heroStages(h.id);
        const wins = route.filter(s => progress[s.key]).length;
        return <button key={h.id} aria-expanded={h.id === selected} aria-label={h.name + '闯关明细，已过 ' + wins + ' 关'}
          onClick={() => select(h.id === selected ? undefined : h.id)}>
          <span className="hero-arc" style={{ background: `conic-gradient(var(--scene-gold) ${wins / route.length}turn, transparent 0)` }}>
            <Portrait hero={h} />
          </span>
          <b className="brush">{h.name}</b>
          <small>{wins === route.length ? '通关' : wins + '/' + route.length}</small>
        </button>;
      })}
    </div>
    {hero ? <table className="rank-table stage-times">
      <caption>{hero.name}出战 · 最佳步数</caption>
      <thead><tr><th>擂主</th>{difficulties.map(d => <th key={d}>{levels[d].name}</th>)}</tr></thead>
      <tbody>{bosses.map(({ id }) => <tr key={id}><th scope="row">{getHeroById(id)!.name}</th>
        {heroStages(hero.id).filter(stage => stage.boss === id).map(stage =>
          <td key={stage.key}>{progress[stage.key] ? progress[stage.key] + ' 步' : unlocked(stage, progress) ?
            '待挑战' : <LockKeyhole size={14} aria-label="未解锁" />}</td>)}
      </tr>)}</tbody>
    </table> : <p>点选武将，查看各关最佳步数</p>}
  </section>;
}

function Profile({ startForm, bindOnly, showSkins }: { startForm?: 'bind' | 'login'; bindOnly: boolean; showSkins(): void }) {
  const { name, persistent, syncing, pending, error, pieceSkin, battles } = usePlayer();
  const [edited, setDraft] = useState<string>();
  const draft = edited ?? name;
  const [saved, setSaved] = useState(false);
  const favorite = getAllHeroes().filter(h => battles.heroes[h.id]).sort((a, b) => battles.heroes[b.id] - battles.heroes[a.id])[0];
  return <div className="profile-home">
    <div className="profile-identity">
      <form className="profile-edit" onSubmit={event => {
        event.preventDefault();
        renamePlayer(draft);
        setDraft(undefined);
        setSaved(true);
      }}>
        <div className="player-mark" aria-hidden>
          {favorite ? <Portrait hero={favorite} /> : <img src="/art/logo.svg?v=3" alt="" />}
        </div>
        <div>
          <label htmlFor="player-name">公开昵称 <Pencil size={13} /></label>
          <input id="player-name" maxLength={24} value={draft} autoComplete="off"
            onChange={event => { setDraft(event.target.value); setSaved(false); }} />
        </div>
        {draft !== name && <button className="primary" disabled={!cleanName(draft)}>保存</button>}
      </form>
      <p className="profile-note" role="status">{draft !== name ? '最多 12 个字，在联机房间和闯关榜展示。' :
        saved ? '昵称已保存。' : favorite ? '常用武将 · ' + favorite.name + '　出战 ' + battles.heroes[favorite.id] + ' 局' : '在联机房间和闯关榜展示'}</p>
    </div>
    <div className="profile-stats">
      <CampaignProgress />
      <BattleSummary />
      <CaptureSummary />
      <Library profile />
    </div>
    <div className="profile-account">
      <PlayerAccess unsaved={draft !== name} bindOnly={bindOnly} startForm={startForm} />
      {!persistent && <p className="profile-note">当前浏览器无法保存身份，关闭页面后进度可能丢失。</p>}
      {syncing ? <p role="status">正在同步…</p> : (pending.length > 0 || error) &&
        <button className="sync-retry" onClick={() => void syncPlayer()}><RefreshCw size={15} />有记录待同步，点击重试</button>}
    </div>
    {!pieceSkin && <button className="gift-row" onClick={showSkins}><GiftLabel /></button>}
  </div>;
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
  return <section className="leaderboard">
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
    <details className="rank-rule"><summary>排名规则<ChevronDown size={16} /></summary>
      <p>先比通关数，再比各关最少步数之和，仍相同则先达成者在前。展示前 50 名。</p>
    </details>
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
  </section>;
}

type Tab = 'profile' | 'ranking' | 'skins' | 'bind' | 'login';

export function PlayerPanel({ profile = false, result = false, bindOnly = false, gift }: {
  profile?: boolean; result?: boolean; bindOnly?: boolean; gift?: 'home' | 'announcement';
}) {
  const name = usePlayer(state => state.name);
  const identity = usePlayer(state => state.key);
  const bound = usePlayer(s => s.emailBound);
  const chosen = usePlayer(s => s.pieceSkin);
  const suggestBinding = usePlayer(s => s.firstWin && !s.backedUp && !s.emailBound && s.persistent);
  const initial = gift ? 'skins' : profile ? 'profile' : 'ranking';
  const [tab, setTab] = useState<Tab>(initial);
  const startForm = tab === 'bind' || tab === 'login' ? tab : undefined;
  const current = startForm ? (bound ? 'skins' : 'profile') : tab;
  const [open, setOpen] = useState(false);
  const hasGift = !chosen;
  if (gift && !hasGift && !open) return null;
  return (
    <Dialog.Root open={open} onOpenChange={next => { setOpen(next); if (!next) setTab(initial); }}>
      {gift ? <Dialog.Trigger className={gift === 'home' ? 'gift-badge' : 'gift-row'}>
        <GiftLabel compact={gift === 'home'} />
      </Dialog.Trigger> : profile ? <Dialog.Trigger className="notice-toggle player-trigger" aria-label="玩家档案">
        <UserRound size={16} /><span>{name}</span>
      </Dialog.Trigger> : <Dialog.Trigger className="rank-trigger"><Trophy size={17} />闯关榜</Dialog.Trigger>}
      {result && suggestBinding && <div className="save-prompt">
        <Dialog.Trigger onClick={() => setTab('bind')}>绑定邮箱</Dialog.Trigger>
        ，保存进度和排名，获赠「赤金玄玉」棋子
      </div>}
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade player-shade" />
        <Dialog.Content className="sheet scene-backdrop folio player-sheet">
          <header>
            <Dialog.Title className="brush">{current === 'ranking' ? '闯关榜' : current === 'skins' ? '棋子外观' : '玩家档案'}</Dialog.Title>
            <Dialog.Description className="sr-only">玩家身份、通关进度、棋子外观与全服排名</Dialog.Description>
            <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
          </header>
          <div className="mode-tabs" role="group" aria-label="档案栏目">
            <button aria-pressed={current === 'profile'} onClick={() => setTab('profile')}><UserRound size={16} />我的档案</button>
            <button aria-pressed={current === 'skins'} onClick={() => setTab('skins')}><Gift size={16} />棋子外观</button>
            <button aria-pressed={current === 'ranking'} onClick={() => setTab('ranking')}><Trophy size={16} />排行榜</button>
          </div>
          <div className="sheet-body" key={current}>
            {current === 'profile' ? <Profile key={identity} startForm={startForm} bindOnly={bindOnly} showSkins={() => setTab('skins')} /> :
              current === 'skins' ? <PieceWardrobe key={identity} bind={() => setTab('bind')} login={bindOnly ? undefined : () => setTab('login')} /> : <Leaderboard />}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
