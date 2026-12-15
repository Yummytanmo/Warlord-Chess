import { useLayoutEffect, useRef, useState } from 'react';
import { skillArt } from '@/effects/skillArt';
import { useEffects } from '@/effects/preferences';
import { PlayerColor, type GameState, type Position } from '@/types/game';
import { Portrait } from '../Portrait';
import { BOARD_HEIGHT, BOARD_WIDTH, getDisplayPos, gridToPixel } from './constants';
import './skill-effects.css';

type Art = NonNullable<ReturnType<typeof skillArt>>;
const rays = [0, 49, 95, 126, 173, 224, 257, 302, 335];

function Emblem({ hero, id }: Art) {
  switch (hero.id) {
    case 'yuji':
      return <g className="blossom" fill="currentColor" stroke="#fff3cf" strokeWidth="1.3">
        {rays.map((angle, i) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path className="petal" style={{ animationDelay: i % 3 * 56 + 'ms' }}
              d="M0 -22 Q-18 -31 -6 -46 L-1 -42 L4 -48 Q18 -34 0 -22Z" />
          </g>
        ))}
      </g>;
    case 'hanxin':
      return <g className="array" fill="none" stroke="currentColor" strokeWidth="3">
        {[0, 90, 180, 270].map(r => <path key={r} transform={`rotate(${r})`}
          d="M-36 -15V-36H-15 M-28 -20V-28H-20 M-40 -26V-40H-26" />)}
        <path d="M-7 -37L0 -44L7 -37L0 -30Z M-7 37L0 44L7 37L0 30Z" fill="#ffdd84" />
      </g>;
    case 'xiaohe':
      return <path className="moon" d="M-28 -28A40 40 0 1 0 36 19A37 37 0 0 1 -28 -28"
        fill="#fffdcf" stroke="currentColor" strokeWidth="2" />;
    case 'zhangliang':
      return <g className="orbit" stroke="currentColor" fill="none" strokeWidth="2">
        <circle r="46" strokeDasharray="1 5" strokeWidth="4" />
        <path d="M0 -53L46 26H-46Z M0 53L-46 -26H46Z" />
        {[0, 60, 120, 180, 240, 300].map(r =>
          <circle key={r} transform={`rotate(${r})`} cy="-52" r="4" fill="#fff8b1" />)}
      </g>;
    case 'fankuai':
      if (id === 'fankuai_huzhu') return <g className="guard" fill="#eb990e24" stroke="#fffbba" strokeWidth="4">
        <path d="M0 -49L41 -34V-3Q40 29 0 48Q-40 29 -41 -3V-34Z" />
        <path d="M-29 17Q-24 29 0 40Q24 29 29 17" stroke="currentColor" />
      </g>;
      return <g className="slashes" fill="#fff6bd" stroke="currentColor" strokeWidth="2">
        <path d="M-54 53L-2 -5L55 -54L3 6Z M-50 -52L6 -3L50 52L-6 3Z" />
      </g>;
    case 'liubang':
      return <g className="orbit" fill="#fff4ad" stroke="currentColor" strokeWidth="2">
        {[0, 120, 240].map(r => <path key={r} transform={`rotate(${r})`}
          d="M-49 -4Q-38 -55 12 -39Q-16 -42 -34 -19L-26 -21Z" />)}
      </g>;
    default:
      return <g className="wings" fill="currentColor" stroke="#ffe7a1" strokeWidth="1.4">
        {[-1, 1].map(s => <path key={s} transform={`scale(${s} 1)`}
          d="M25 22Q41 -23 74 -29L50 -5L64 -10L45 11L54 10L27 32L34 14Z" />)}
      </g>;
  }
}

function ImpactArt({ art, flip }: { art: Art; flip: boolean }) {
  function point(pos: Position) {
    const { x, y } = getDisplayPos(pos.x, pos.y, flip);
    return gridToPixel(x, y);
  }
  return <svg className="skill-field" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}>
    {art.strikes.map(({ from, at }, i) => {
      const end = point(at);
      const start = from && point(from);
      const trail = start && `M${start.x} ${start.y}L${end.x} ${end.y}`;
      return <g key={i}>
        {trail && <g className="skill-trail" strokeLinecap="round">
          <path d={trail} pathLength="1" stroke="currentColor" strokeWidth="12" opacity=".6" />
          <path d={trail} pathLength="1" stroke="#fff8a8" strokeWidth="4" />
        </g>}
        <g transform={`translate(${end.x} ${end.y})`}>
          <circle className="shockwave" r="38" fill="none" stroke="currentColor" strokeWidth="4" />
          <circle className="shockwave inner" r="33" fill="none" stroke="#fffbd2" strokeWidth="3" />
          <Emblem {...art} />
          {rays.map((angle, n) => <g key={angle} transform={`rotate(${angle})`}>
            <path className="gold-spark" d="M0 -27L-2 -36L0 -49L2 -36Z"
              fill={n % 2 ? 'currentColor' : '#fffecd'} style={{ animationDuration: 410 + n % 3 * 90 + 'ms' }} />
          </g>)}
        </g>
      </g>;
    })}
  </svg>;
}

function SkillTitle({ hero, color, name, rank, flip }: Art & { flip: boolean }) {
  const row = getDisplayPos(4, rank, flip).y;
  const top = gridToPixel(4, row).y * 100 / BOARD_HEIGHT;
  return <div className="skill-title" style={{ top: top + '%' }}>
    <svg viewBox="0 0 480 86" preserveAspectRatio="none" className="skill-ink">
      <path fill="currentColor" d="M18 36L97 15L63 14L183 5L392 7L358 11L470 15L421 24L448 38L376 69L79 80L110 73L18 76L74 52Z" />
      <path fill="#201f1c" d="M2 46L60 33L34 31L142 14L69 15L192 6L179 9L332 6L310 10L445 12L421 17L478 20L405 30L451 33L401 40L472 42L433 48L445 51L371 62L412 65L363 67L390 70L266 74L288 77L83 74L147 69L28 68L65 59L13 61L79 48Z" />
      <path fill="#ecc888" d="M35 30L139 10L255 6L126 15Z M308 72L444 54L388 65Z M14 69L110 62L69 68Z M400 26L472 23L416 28Z" />
      <path fill="currentColor" d="M0 53L90 40L59 49Z M356 74L473 52L398 72Z M38 29L197 4L128 9Z M367 8L469 11L414 13Z" />
    </svg>
    <Portrait hero={hero} />
    <span className="caster brush">{hero.name}</span>
    <strong className="brush">{name}</strong>
    <span className={'skill-seal ' + color}>{color === PlayerColor.RED ? '红' : '黑'}</span>
  </div>;
}

function Playback({ game, flip }: { game: GameState; flip: boolean }) {
  const previous = useRef(game);
  const [art, setArt] = useState<Art>();
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = game;
    if (before === game) return;
    if (game.roundId === before.roundId && game.actionCount === before.actionCount && game.gamePhase === before.gamePhase) return;
    setArt(document.hidden ? undefined : skillArt(before, game));
  }, [game]);
  if (!art) return null;
  return (
    <div className={'skill-fx ' + art.hero.id} key={game.actionCount} data-skill={art.id}
      aria-hidden="true" onAnimationEnd={event => {
        if (event.target === event.currentTarget) setArt(undefined);
      }}>
      <ImpactArt art={art} flip={flip} />
      {art.announce && <SkillTitle {...art} flip={flip} />}
    </div>
  );
}

export function SkillEffects({ game, flip }: { game: GameState; flip: boolean }) {
  const { active } = useEffects();
  return active ? <Playback game={game} flip={flip} /> : null;
}
