import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import Board from '@/components/game/board/KonvaBoard';
import { pieceText } from '@/components/game/board/constants';
import { formatMove } from '@/components/game/board/notation';
import { replayFrames, type Replay } from '@/lib/replay';
import type { BoardAction } from '@/lib/ai/settings';
import { studiedReplay } from '@/store/library';
import { PlayerColor, type GameState } from '@/types/game';

function describe(action: BoardAction, before: GameState, after: GameState) {
  const actor = before.players.find(p => p.color === before.currentPlayer)!;
  const side = actor.color === PlayerColor.RED ? '红' : '黑';
  if (action.type === 'move') {
    const move = after.moveHistory.at(-1)!;
    const hit = move.capturedPiece;
    const capture = hit ? ' · 吃' + pieceText(hit.type, hit.color) : '';
    const additional = before.turnState?.sourceSkillId;
    const skill = actor.hero.skills.find(s => s.id === additional)?.name;
    const check = move.isCheck && !after.winner ? ' · 将军' : '';
    const saved = !hit && before.board.getPiece(move.to) ? ' · 救将' : '';
    return side + ' ' + (skill ? skill + ' · ' : '') + formatMove(move) + capture + saved + check;
  }
  if (action.type === 'skip') return side + (before.turnState?.phase === 'end' && !before.decisions?.length ? ' 结束回合' : ' 跳过');
  const skill = actor.hero.skills.find(s => s.id === action.skillId);
  const target = action.target;
  const pieces = target?.pieceIds?.map(id => before.players.flatMap(p => p.pieces).find(p => p.id === id))
    .map(p => p ? (p.color === PlayerColor.RED ? '红' : '黑') + pieceText(p.type, p.color) : '').join('、');
  const pos = target?.position;
  const detail = target?.option ? target.option === 'pawn' ? '换兵' : '换原棋种'
    : [pieces, pos && '红方视角 · 第' + (pos.y + 1) + '行第' + (pos.x + 1) + '列'].filter(Boolean).join(' ');
  return side + ' ' + (skill?.name ?? '技能') + (detail ? ' · ' + detail : '');
}

function reconstruct(record: Replay) {
  try {
    const frames = replayFrames(record);
    const labels = ['开局布阵', ...record.actions.map((action, i) => describe(action, frames[i], frames[i + 1]))];
    return { frames, labels };
  } catch { return null; }
}

export default function Review({ record }: { record: Replay }) {
  const data = useMemo(() => reconstruct(record), [record]);
  const [index, jump] = useState(0);
  const [playing, play] = useState(false);
  const [flip, setFlip] = useState(record.side === PlayerColor.BLACK);
  const [eventsOnly, filter] = useState(false);
  const [speed, setSpeed] = useState(1);
  const current = useRef<HTMLButtonElement>(null);
  const last = record.actions.length;
  const seek = (i: number) => { play(false); jump(Math.max(0, Math.min(last, i))); };
  useEffect(() => {
    if (!data) return;
    if (index === last) {
      play(false);
      if (last) studiedReplay();
    } else if (playing) {
      const timer = window.setTimeout(() => jump(index + 1), 1250 / speed);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [data, index, last, playing, speed]);
  useEffect(() => {
    const row = current.current;
    const list = row?.parentElement;
    if (list && row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, [index, eventsOnly]);
  if (!data) return <p role="alert">棋谱不完整或与当前规则不兼容，无法回放。其他棋谱仍可查看。</p>;
  const state = data.frames[index];
  return <div className="review-body">
    <div className="review-main">
      <div className="board-frame"><Board review={state} flipBoard={flip} /></div>
      <div className="review-caption" aria-live="polite">
        <strong>{index} / {last}</strong><span>{data.labels[index]}{index === last && ' · ' + record.reason}</span>
      </div>
      <input type="range" max={last} min={0} value={index} aria-label="回放进度" onChange={e => seek(Number(e.target.value))} />
      <div className="review-controls">
        <button aria-label="回到开局" disabled={!index} onClick={() => seek(0)}><SkipBack /></button>
        <button aria-label="上一步" disabled={!index} onClick={() => seek(index - 1)}><ChevronLeft /></button>
        <button className="review-play" aria-label={playing ? '暂停回放' : '自动回放'}
          onClick={() => { if (index === last) jump(0); play(!playing); }}>{playing ? <Pause /> : <Play />}</button>
        <button aria-label="下一步" disabled={index === last} onClick={() => seek(index + 1)}><ChevronRight /></button>
        <button aria-label="跳到终局" disabled={index === last} onClick={() => seek(last)}><SkipForward /></button>
        <button aria-label="翻转棋盘" aria-pressed={flip} onClick={() => setFlip(!flip)}><ArrowUpDown /></button>
        <select aria-label="回放速度" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}
        </select>
      </div>
    </div>
    <section className="review-log" aria-label="棋谱">
      <label><b>棋谱</b><input type="checkbox" checked={eventsOnly} onChange={e => filter(e.target.checked)} />只看关键操作</label>
      <div>
        {data.labels.map((text, i) => {
          const move = data.frames[i].moveHistory.at(-1);
          if (eventsOnly && i && i !== last && record.actions[i - 1].type !== 'skill' && !(record.actions[i - 1].type === 'move' &&
            (move?.capturedPiece || move?.isCheck || data.frames[i - 1].turnState?.sourceSkillId))) return null;
          return <button key={i} onClick={() => seek(i)} aria-current={index === i ? 'step' : undefined}
            ref={index === i ? current : undefined}>
            <small>{i}</small>{text}
          </button>;
        })}
      </div>
    </section>
  </div>;
}
