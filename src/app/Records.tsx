import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  History, Pause, Play, ScrollText, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { makeRecord, replayRecord, type GameRecord } from '@/lib/gameRecord';
import { levels, type BoardAction } from '@/lib/ai/settings';
import { getHeroById } from '@/lib/heroes';
import { chapters } from '@/lib/story';
import { studiedReplay } from '@/store/library';
import { GamePhase, PlayerColor, type GameState } from '@/types/game';
import { archiveLimits, forgetGame, useArchive, type SavedGame } from '@/store/archive';
import { useGameStore } from '@/store/gameStore';
import { ReplayBoard } from '@/components/game/board/Board';
import { BoardGate } from '@/components/game/board/BoardGate';
import { Portrait } from '@/components/game/Portrait';
import { ConfirmAction } from '@/components/game/RequestDialog';
import { changeScene } from './sceneChange';
import './records.css';

const side = (color: PlayerColor) => color === PlayerColor.RED ? '红方' : '黑方';
const result = (record: GameRecord) => !record.end ? '未完' : record.end.winner ? side(record.end.winner) + '胜' : '和棋';
const lineup = (record: GameRecord) => record.mode === 'classic' ? '经典象棋' :
  chapters.find(c => c.id === record.chapter)?.title ?? getHeroById(record.red)!.name + ' 对 ' + getHeroById(record.black)!.name;
const mode = ({ ai, onlineSide, record }: SavedGame) => record.chapter ? '战役' : ai ? (ai.campaign ? '闯关' : 'AI') + ' · ' + levels[ai.difficulty].name :
  onlineSide ? '联机' : '同屏';
const moves = (record: GameRecord) => record.actions.filter(a => a.type === 'move').length;
const date = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function resume(id: string) {
  changeScene(() => {
    if (!useGameStore.getState().resumeGame(id)) toast.error('无法恢复这盘棋，棋谱可能已损坏或版本不兼容。');
  });
}

export function ContinueGame({ disabled }: { disabled: boolean }) {
  const last = useArchive(s => s.games.find(g => !g.record.end));
  if (!last) return null;
  return <button className="continue-match" disabled={disabled} aria-label="继续本机对局" onClick={() => resume(last.id)}>
    <Play size={18} /><span>继续本机对局<small>{mode(last)} · {lineup(last.record)} · {moves(last.record)} 步</small></span>
    <ChevronRight size={18} />
  </button>;
}

function SavedRow({ game, open }: { game: SavedGame; open(): void }) {
  const { record, ai, onlineSide } = game;
  const color = ai?.color ?? onlineSide;
  return <li className="saved-game" data-record={game.id}>
    <button className="saved-replay" onClick={open} aria-label={record.end ? '复盘' : '棋谱'}
      aria-describedby={'game-' + game.id}>
      <span className="saved-lineup" aria-hidden>
        {record.mode === 'classic' ? <img src="/art/logo.svg?v=3" alt="" /> :
          [record.red, record.black].map((id, i) => <Portrait key={i} hero={getHeroById(id)!} />)}
      </span>
      <span className="saved-info" id={'game-' + game.id}>
        <strong>{lineup(record)}</strong>
        <span className={'saved-result ' + (record.end?.winner ?? '')}>{result(record)}</span>
        <span>{mode(game)}{color && ' · 执' + side(color)[0]} · {moves(record)} 步</span>
        <small>{date.format(game.updated)}{record.end?.endReason && <> · <span>{record.end.endReason}</span></>}</small>
      </span>
      <span className="saved-link">{record.end ? '复盘' : '棋谱'}<ChevronRight size={15} /></span>
    </button>
    <div className="saved-actions">
      {!record.end && <button className="primary" aria-describedby={'game-' + game.id} onClick={() => resume(game.id)}>继续</button>}
      <ConfirmAction title="删除棋谱" detail={'将从本机移除这盘「' + lineup(record) + '」和存档，不影响战绩或排名。'}
        onConfirm={() => forgetGame(game.id)}>
        <Trash2 size={16} /><span className="sr-only">删除棋谱</span>
      </ConfirmAction>
    </div>
  </li>;
}

function Sheet({ children, viewing }: { children: ReactNode; viewing?: boolean }) {
  return <Dialog.Portal>
    <Dialog.Overlay className="sheet-shade" />
    <Dialog.Content className={'sheet scene-backdrop folio records-sheet ' + (viewing ? 'replay-sheet' : 'archive-sheet')}>
      {children}
    </Dialog.Content>
  </Dialog.Portal>;
}

export function HistoryButton() {
  const { games, persistent } = useArchive();
  const [selected, select] = useState<SavedGame>();
  const [filter, setFilter] = useState('全部');
  const list = useRef<HTMLDivElement>(null);
  const position = useRef<{ id: string; top: number }>();
  const rows = games.filter(g => filter === '全部' || Boolean(g.record.end) === (filter === '已结束'));
  const finished = games.filter(g => g.record.end).length;
  useEffect(() => {
    if (!selected && list.current && position.current) {
      const { id, top } = position.current;
      list.current.scrollTop = top;
      list.current.querySelector<HTMLButtonElement>(`[data-record="${id}"] button`)?.focus({ preventScroll: true });
      position.current = undefined;
    }
  }, [selected]);
  return <Dialog.Root onOpenChange={() => { position.current = undefined; select(undefined); setFilter('全部'); }}>
    <Dialog.Trigger><History size={17} />历史对局</Dialog.Trigger>
    <Sheet viewing={!!selected}>
      {selected ? <Replay record={selected.record} color={selected.ai?.color ?? selected.onlineSide} back={() => select(undefined)} /> : <>
        <header>
          <Dialog.Title className="brush">历史对局</Dialog.Title>
          <Dialog.Close aria-label="关闭历史对局"><X size={22} /></Dialog.Close>
        </header>
        {!persistent && <p role="alert">无法写入本机存储，离开页面后棋谱可能丢失。</p>}
        <div className="mode-tabs" role="group" aria-label="筛选棋局">
          {Object.entries({ 全部: games.length, 未完成: games.length - finished, 已结束: finished }).map(([f, count]) =>
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}
              <small aria-hidden>{count}</small>
            </button>)}
        </div>
        <div className="sheet-body" key={filter} ref={list}>
          {rows.length ? <ul>{rows.map(g => <SavedRow key={g.id} game={g} open={() => {
            position.current = { id: g.id, top: list.current!.scrollTop };
            select(g);
          }} />)}</ul> :
            <div className="empty-shelf">
              <div aria-hidden><img src="/art/logo.svg?v=3" alt="" /></div>
              <strong>{games.length ? '暂无' + filter + '的棋局' : '还没有棋谱'}</strong>
              <p>同屏、AI 和闯关开局后自动保存。<br />联机对弈结束后收录。</p>
              {games.length ? <button className="primary" onClick={() => setFilter('全部')}>查看全部</button> :
                <Dialog.Close className="primary">返回首页</Dialog.Close>}
            </div>}
        </div>
        <Dialog.Description>本机保留最近 {archiveLimits.unfinished} 盘未完棋局和 {archiveLimits.finished} 盘终局。棋谱按档案分开保存。</Dialog.Description>
      </>}
    </Sheet>
  </Dialog.Root>;
}

export function CurrentRecord({ game, actions, color, online }: {
  game: GameState; actions: BoardAction[]; color: PlayerColor | null; online: boolean;
}) {
  const [record, select] = useState<GameRecord>();
  const chapter = useGameStore(s => s.chapter?.id);
  const finished = game.gamePhase === GamePhase.GAME_OVER;
  if (!actions || actions.length !== game.actionCount || (!actions.length && !finished)) return null;
  return <Dialog.Root onOpenChange={open => select(open ? makeRecord(game, actions, chapter) : undefined)}>
    <Dialog.Trigger className={'view-record' + (finished ? ' terminal' : '')}>
      <ScrollText size={16} />{finished ? '复盘本局' : '查看棋谱'}
    </Dialog.Trigger>
    <Sheet viewing>{record && <Replay record={record} color={color ?? undefined} live={online && !record.end} />}</Sheet>
  </Dialog.Root>;
}

type ReplayProps = { record: GameRecord; color?: PlayerColor; live?: boolean };

function Replay({ back, ...props }: ReplayProps & { back?: () => void }) {
  const { record } = props;
  return <>
    <header>
      {back && <button className="back-records" aria-label="返回历史对局" onClick={back}><ArrowLeft size={19} /></button>}
      <Dialog.Title className="brush">棋局复盘</Dialog.Title>
      <Dialog.Description>{lineup(record)} · <span className={record.end?.winner}>{result(record)}</span></Dialog.Description>
      <Dialog.Close aria-label="关闭复盘"><X size={22} /></Dialog.Close>
    </header>
    <BoardGate replay>
      <ReplayContent {...props} />
    </BoardGate>
  </>;
}

function ReplayContent({ record, color, live }: ReplayProps) {
  const replay = useMemo(() => replayRecord(record), [record]);
  const [index, setIndex] = useState(0);
  const [flip, setFlip] = useState(color === PlayerColor.BLACK);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [eventsOnly, setEventsOnly] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ x: number; y: number }>();
  const last = record.actions.length;
  function seek(next: number) {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(last, next)));
  }
  useEffect(() => { content.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (replay && record.end && last && index === last) studiedReplay();
  }, [replay, record.end, index, last]);
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
    if (!playing) return;
    if (index === last) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setIndex(index + 1), 1400 / speed);
    return () => window.clearTimeout(timer);
  }, [index, last, playing, speed, eventsOnly]);
  const frame = replay?.frames[index];
  const entry = replay?.entries[index - 1];
  if (!replay || !frame) return <p role="alert">这份棋谱已损坏或与当前棋规不兼容，无法复盘。</p>;
  return (
    <div className="replay-content" ref={content} tabIndex={-1} onKeyDown={event => {
      if (event.target instanceof HTMLInputElement || event.altKey || event.metaKey || event.ctrlKey) return;
      switch (event.key) {
        case 'ArrowLeft': seek(index - 1); break;
        case 'ArrowRight': seek(index + 1); break;
        case 'Home': seek(0); break;
        case 'End': seek(last); break;
        default: return;
      }
      event.preventDefault();
    }}>
      <div className="replay-stage" onTouchStart={event => {
        const touch = event.touches[0];
        swipe.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : undefined;
      }} onTouchEnd={event => {
        const start = swipe.current;
        swipe.current = undefined;
        if (!start) return;
        const end = event.changedTouches[0];
        const dx = end.clientX - start.x;
        if (Math.abs(dx) > Math.max(40, 2 * Math.abs(end.clientY - start.y))) seek(index + (dx < 0 ? 1 : -1));
      }}>
        <ReplayBoard game={frame} previous={replay.frames[index - 1]} flip={flip} />
      </div>
      <div className="replay-navigation">
        <div className="replay-caption" role="status">
          <b className={entry?.color}>{entry ? side(entry.color) + ' · ' + entry.title : '开局'}</b>
          <span>{entry && '第 ' + entry.turn + ' 回合 · '}{index} / {last}</span>
          <p key={index}>{entry ? entry.detail : '红方先行'}
            {!entry && frame.players.map(({ color }) => frame.markers?.[color] != null &&
              <span key={color}> · {side(color)}兵符 × {frame.markers[color]}</span>)}
            {index === last && record.end && '　' + frame.endReason + ' · ' + result(record)}</p>
        </div>
        <input type="range" aria-label="复盘进度" min={0} max={last} value={index} disabled={!last}
          style={{ backgroundSize: `${last ? index / last * 100 : 0}% 3px, 100% 3px` }}
          onChange={e => seek(e.target.valueAsNumber)} />
        <div className="replay-controls">
          <button disabled={!last} aria-label={`播放速度 ${speed} 倍`} title="切换播放速度"
            onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? .5 : speed === .5 ? 4 : 1)}>{speed}×</button>
          <button onClick={() => seek(0)} disabled={!index} aria-label="回到开局"><ChevronsLeft /></button>
          <button onClick={() => seek(index - 1)} disabled={!index} aria-label="上一步"><ChevronLeft /></button>
          <button className="auto-replay" disabled={!last} aria-label={playing ? '暂停' : '自动播放'}
            onClick={() => { if (index === last) setIndex(0); setPlaying(!playing); }}>
            {playing ? <Pause size={20} /> : <Play size={20} />}</button>
          <button onClick={() => seek(index + 1)} disabled={index === last} aria-label="下一步"><ChevronRight /></button>
          <button onClick={() => seek(last)} disabled={index === last} aria-label="跳至最后"><ChevronsRight /></button>
          <button onClick={() => setFlip(!flip)} aria-label="翻转棋盘" aria-pressed={flip}><ArrowUpDown size={18} /></button>
        </div>
      </div>
      <div className="replay-timeline">
        <h3><ScrollText size={18} />完整棋谱 <span>{moves(record)} 步 · {last} 次操作</span>
          {last > 0 && <label className="replay-filter">
            <input type="checkbox" checked={eventsOnly} onChange={e => setEventsOnly(e.target.checked)} />
            只看关键操作
          </label>}
        </h3>
        {live && <p>查看期间联机棋钟继续计时</p>}
        <div className="replay-list">
          <button aria-current={index === 0} ref={index === 0 ? current : undefined} onClick={() => seek(0)}>
            <strong>开局</strong> <span>{lineup(record)}</span>
          </button>
          {replay.entries.filter(item => {
            if (!eventsOnly || item.index === last || item.type === 'skill') return true;
            const move = replay.frames[item.index].moveHistory.at(-1);
            return item.type === 'move' && (move?.capturedPiece || move?.isCheck ||
              replay.frames[item.index - 1].turnState?.sourceSkillId);
          }).map(item => <button key={item.index} ref={item.index === index ? current : undefined}
            aria-current={item.index === index} onClick={() => seek(item.index)}>
            <small>{(eventsOnly || replay.entries[item.index - 2]?.turn !== item.turn) && <>
              <span className="sr-only">第 {item.turn} 回合 · {side(item.owner)}</span>
              <span aria-hidden>{item.turn}</span></>}</small>
            <b className={item.color}>{side(item.color)[0]}</b>
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
          </button>)}
        </div>
        {last > 0 && <p className="replay-tip">
          <span>方向键切换招法</span><span>左右滑动棋盘切换招法</span>
        </p>}
      </div>
    </div>
  );
}
