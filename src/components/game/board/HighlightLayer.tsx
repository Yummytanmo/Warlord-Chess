import { useId } from 'react';
import type { Position, Move, Flower } from '@/types/game';
import { BOARD_HEIGHT, BOARD_WIDTH, COLORS, gridToPixel, getDisplayPos } from './constants';

interface Props {
  last?: Move;
  changed?: Position[];
  flowers?: Flower[];
  flowerTarget?: Position;
  selectedPosition?: Position;
  cursor?: Position;
  emptySquares: Position[];
  flipBoard: boolean;
}

export function FlowerMark({ color }: Pick<Flower, 'color'>) {
  return <>
    {[0, 72, 144, 216, 288].map(angle => <circle key={angle} transform={`rotate(${angle})`}
      cy="-11" r="10" fill={color === 'red' ? '#bc3553' : '#5a3b79'} stroke="#fff0cf" strokeWidth="1.5" />)}
    <circle r="5" fill="#ffdb67" />
  </>;
}

export function HighlightLayer({ last, changed, selectedPosition, emptySquares, flipBoard, cursor, flowers, flowerTarget }: Props) {
  const glow = useId();
  function point(position: Position) {
    const pos = getDisplayPos(position.x, position.y, flipBoard);
    const { x, y } = gridToPixel(pos.x, pos.y);
    return `translate(${x} ${y})`;
  }
  return (
    <svg aria-hidden className="board-highlights" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} fill="none">
      {flowers?.map(f => (
        <g key={f.position.x + '-' + f.position.y} transform={point(f.position)}>
          <FlowerMark color={f.color} />
        </g>
      ))}
      {flowerTarget && <circle transform={point(flowerTarget)} r="29" stroke="#a62752" strokeWidth="4" strokeDasharray="6 3" />}
      {changed?.map(pos => <circle key={pos.x + '-' + pos.y} transform={point(pos)} r="32"
        stroke={COLORS.validMove} strokeWidth="4" fill="#6995d944" />)}
      {last && !selectedPosition && <>
        <circle transform={point(last.from)} r="26" stroke="#a34b12" strokeWidth="3"
          fill="#ce560724" strokeDasharray="8 5.6" />
        <g transform={point(last.to)}>
          {[0, 90, 180, 270].map(angle => <path key={angle} transform={`rotate(${angle})`}
            d="M-31 -18 V-26 Q-31 -31 -26 -31 H-18" stroke="#a1400e" strokeWidth="4" strokeLinecap="round" />)}
        </g>
      </>}
      {selectedPosition && <circle transform={point(selectedPosition)} r="33.5" stroke={COLORS.selection} strokeWidth="3" />}
      {emptySquares.length > 0 && <>
        <defs>
          <linearGradient id={glow} x2="0%" y2="100%">
            <stop stopColor="#628bce" />
            <stop offset=".45" stopColor={COLORS.validMove} />
            <stop offset="1" stopColor="#193568" />
          </linearGradient>
        </defs>
        {emptySquares.map((pos, i) => <circle key={i} transform={point(pos)} r="10.5"
          fill={`url(#${glow})`} stroke="#fffae0" strokeWidth="2.5" />)}
      </>}
      {cursor && <rect {...gridToPixel(cursor.x, cursor.y)} transform="translate(-33 -33)" width="66" height="66"
        rx="9" stroke="#213f73" strokeWidth="4" />}
    </svg>
  );
}
