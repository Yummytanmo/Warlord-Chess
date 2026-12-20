import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { GamePhase, type GameState } from '@/types/game';
import { kingOf } from '@/lib/skillTargets';
import { useEffects } from '@/effects/preferences';
import { Portrait } from '../Portrait';
import { BOARD_HEIGHT, BOARD_WIDTH, getDisplayPos, gridToPixel } from './constants';
import './checkEffect.css';

// Each motif is drawn around the threatened king, in board coordinates.
const marks = {
  xiangyu: { ink: '#a3150f', count: 3, shape: 'M-92 36 Q-32 -68 86 -63 Q-30 -48 -92 36Z' },
  liubang: { ink: '#b26808', count: 4, shape: 'M-28 -44 V-66 H-12 V-55 H-20 V-49 H20 V-55 H12 V-66 H28 V-44 Z M0 -73 L7 -64 0 -55 -7 -64Z' },
  hanxin: { ink: '#185493', count: 8, shape: 'M0 -37 L-9 -57 -2 -53 -2 -83 2 -83 2 -53 9 -57 Z' },
  xiaohe: { ink: '#146451', count: 3, shape: 'M-60 -4 A61 61 0 0 1 60 -4 A70 70 0 0 0 -60 -4Z M0 -75 L4 -68 0 -61 -4 -68Z' },
  zhangliang: { ink: '#393d93', count: 8, shape: 'M-14 -52 H14 V-47 H-14 Z M-15 -61 H-2 V-56 H-15 Z M2 -61 H15 V-56 H2 Z M0 -78 L4 -70 0 -63 -4 -70Z' },
  fankuai: { ink: '#b84912', count: 6, shape: 'M-7 -41 L-21 -66 -11 -61 -9 -83 5 -58 18 -74 9 -45 0 -56Z' },
  yuji: { ink: '#c33766', count: 8, shape: 'M0 -39 Q-22 -53 -6 -75 L0 -68 6 -75 Q22 -53 0 -39Z' },
};

export function checkCue(before: GameState, game: GameState) {
  if (before.gamePhase !== GamePhase.PLAYING || game.gamePhase !== GamePhase.PLAYING ||
      game.roundId !== before.roundId || (game.actionCount ?? 0) <= (before.actionCount ?? 0)) return;
  const move = game.moveHistory.length > before.moveHistory.length && game.moveHistory.at(-1);
  const attacker = move && move.isCheck ? move.piece.color :
    game.inCheck && (move || !before.inCheck || before.currentPlayer !== game.currentPlayer)
      ? game.players.find(p => p.color !== game.currentPlayer)?.color : undefined;
  if (!attacker) return;
  const hero = game.players.find(p => p.color === attacker)!.hero;
  const target = kingOf(game.players.find(p => p.color !== attacker)!);
  const mark = marks[hero.id as keyof typeof marks];
  return target && mark ? { hero, mark, position: target.position, id: game.actionCount } : undefined;
}

export function CheckEffect({ game, flip }: { game: GameState; flip: boolean }) {
  const before = useRef(game);
  const { active } = useEffects();
  const [cue, setCue] = useState<ReturnType<typeof checkCue>>();
  useLayoutEffect(() => {
    const prev = before.current;
    before.current = game;
    if (!active || game.gamePhase !== GamePhase.PLAYING || (game.actionCount ?? 0) < (prev.actionCount ?? 0)) {
      setCue(undefined);
    } else if (game.actionCount !== prev.actionCount) setCue(checkCue(prev, game));
  }, [game, active]);
  useLayoutEffect(() => {
    if (!cue) return;
    const id = setTimeout(() => setCue(undefined), 1280);
    return () => clearTimeout(id);
  }, [cue]);
  if (!cue || !active) return null;
  const { hero, mark, position } = cue;
  const square = getDisplayPos(position.x, position.y, flip);
  const { x, y } = gridToPixel(square.x, square.y);
  return <div key={cue.id} aria-hidden className="check-effect" data-hero={hero.id}
    style={{ '--check-ink': mark.ink } as CSSProperties}>
    <svg viewBox={'0 0 ' + BOARD_WIDTH + ' ' + BOARD_HEIGHT}>
      <g transform={'translate(' + x + ' ' + y + ')'}>
        <circle r="34" fill="none" stroke="#fff0b1" strokeWidth="4" />
        <g className="check-mark" fill={mark.ink} stroke="#ffe4a4" strokeWidth="1.8" strokeLinejoin="round">
          {Array.from({ length: mark.count }, (_, i) =>
            <path key={i} transform={'rotate(' + i * 360 / mark.count + ')'} d={mark.shape} />)}
        </g>
      </g>
    </svg>
    <div className="check-call"><Portrait hero={hero} /><span>{hero.name}</span><b>将军</b></div>
  </div>;
}
