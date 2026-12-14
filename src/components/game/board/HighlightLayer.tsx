import { Layer, Circle } from 'react-konva';
import type { Board, Position, Move } from '@/types/game';
import { COLORS, LAYER_NAMES, gridToPixel, getDisplayPos } from './constants';

interface Props {
  board: Board;
  last?: Move;
  selectedPosition?: Position;
  validMoves: Position[];
  flipBoard: boolean;
}

export function HighlightLayer({ board, last, selectedPosition, validMoves, flipBoard }: Props) {
  function point(position: Position) {
    const pos = getDisplayPos(position.x, position.y, flipBoard);
    return gridToPixel(pos.x, pos.y);
  }
  return (
    <Layer name={LAYER_NAMES.highlights} listening={false}>
      {last && !selectedPosition && !validMoves.length && [last.from, last.to].map((pos, i) =>
        <Circle key={i} {...point(pos)} radius={32} stroke="#ac6218" strokeWidth={3} dash={[8, 5]} />)}
      {selectedPosition && <Circle {...point(selectedPosition)} radius={33} stroke={COLORS.selection} strokeWidth={4} />}
      {validMoves.map((pos, i) => board.getPiece(pos)
        ? <Circle key={i} {...point(pos)} radius={32} stroke={COLORS.validMove} strokeWidth={5} />
        : <Circle key={i} {...point(pos)} radius={10} fill={COLORS.validMove} stroke="#fff4d9" strokeWidth={2} />)}
    </Layer>
  );
}
