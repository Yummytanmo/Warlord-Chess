import { Layer, Circle, Rect, Group } from 'react-konva';
import type { Position, Move, Flower } from '@/types/game';
import { COLORS, LAYER_NAMES, gridToPixel, getDisplayPos } from './constants';

interface Props {
  last?: Move;
  flowers?: Flower[];
  flowerTarget?: Position;
  selectedPosition?: Position;
  cursor?: Position;
  emptySquares: Position[];
  flipBoard: boolean;
}

export function HighlightLayer({ last, selectedPosition, emptySquares, flipBoard, cursor, flowers, flowerTarget }: Props) {
  function point(position: Position) {
    const pos = getDisplayPos(position.x, position.y, flipBoard);
    return gridToPixel(pos.x, pos.y);
  }
  return (
    <Layer name={LAYER_NAMES.highlights} listening={false}>
      {flowers?.map(f => (
        <Group key={f.position.x + '-' + f.position.y} {...point(f.position)}>
          {[0, 1, 2, 3, 4].map(i => <Circle key={i} x={11 * Math.sin(i * Math.PI * .4)}
            y={-11 * Math.cos(i * Math.PI * .4)} radius={10} fill={f.color === 'red' ? '#bc3553' : '#5a3b79'} stroke="#fff0cf" strokeWidth={1.5} />)}
          <Circle radius={5} fill="#ffdb67" />
        </Group>
      ))}
      {flowerTarget && <Circle {...point(flowerTarget)} radius={29} stroke="#a62752" strokeWidth={4} dash={[6, 3]} />}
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
