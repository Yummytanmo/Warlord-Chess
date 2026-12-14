import { Layer, Circle, Rect } from 'react-konva';
import type { Position, Move } from '@/types/game';
import { COLORS, LAYER_NAMES, gridToPixel, getDisplayPos } from './constants';

interface Props {
  last?: Move;
  selectedPosition?: Position;
  cursor?: Position;
  emptySquares: Position[];
  flipBoard: boolean;
}

export function HighlightLayer({ last, selectedPosition, emptySquares, flipBoard, cursor }: Props) {
  function point(position: Position) {
    const pos = getDisplayPos(position.x, position.y, flipBoard);
    return gridToPixel(pos.x, pos.y);
  }
  return (
    <Layer name={LAYER_NAMES.highlights} listening={false}>
      {last && !selectedPosition && [last.from, last.to].map((pos, i) =>
        <Circle key={i} {...point(pos)} radius={32} stroke="#a5570d" strokeWidth={i ? 4 : 3}
          fill={i ? undefined : '#ca71142b'} dash={i ? undefined : [8, 6]} />)}
      {selectedPosition && <Circle {...point(selectedPosition)} radius={33} stroke={COLORS.selection} strokeWidth={4} />}
      {emptySquares.map((pos, i) =>
        <Circle key={i} {...point(pos)} radius={10} fill={COLORS.validMove} stroke="#fff4d9" strokeWidth={2} />)}
      {cursor && <Rect {...gridToPixel(cursor.x, cursor.y)} offsetX={33} offsetY={33} width={66} height={66}
        cornerRadius={9} stroke="#165873" strokeWidth={4} />}
    </Layer>
  );
}
