import { memo, useLayoutEffect, useRef } from 'react';
import { Layer, Circle, Text, Group } from 'react-konva';
import type Konva from 'konva';
import type { Piece, PieceType, PlayerColor } from '@/types/game';
import { COLORS, PIECE_CONFIG, LAYER_NAMES, gridToPixel, getDisplayPos, pieceText } from './constants';

interface StoneProps {
  x: number;
  y: number;
  type: PieceType;
  side: PlayerColor;
  selected: boolean;
}

// Keep pointer coordinates attached to the grid while a piece slides into place.
const Stone = memo(function Stone({ x, y, type, side, selected }: StoneProps) {
  const ref = useRef<Konva.Group>(null);
  const initial = useRef({ x, y });
  const color = COLORS[side];

  useLayoutEffect(() => {
    const node = ref.current!;
    const from = node.position();
    if (from.x === x && from.y === y) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.position({ x, y });
      return;
    }
    const start = performance.now();
    let frame: number;
    function slide(time: number) {
      const t = Math.max(0, Math.min(1, (time - start) / 165));
      const eased = 1 - (1 - t) ** 3;
      node.position({ x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased });
      if (t < 1) frame = requestAnimationFrame(slide);
    }
    frame = requestAnimationFrame(slide);
    return () => cancelAnimationFrame(frame);
  }, [x, y]);

  return (
    <Group ref={ref} {...initial.current}>
      <Circle y={3} radius={29} fill="#8b4e20" shadowBlur={5} shadowOpacity={0.38} shadowOffsetY={3} />
      <Circle radius={PIECE_CONFIG.radius} stroke="#764724" strokeWidth={1.8}
        fillLinearGradientStartPoint={{ x: -16, y: -26 }} fillLinearGradientEndPoint={{ x: 18, y: 30 }}
        fillLinearGradientColorStops={[0, '#fffae6', .5, selected ? '#ffd77a' : '#ffe6b3', 1, '#d5964d']} />
      <Circle radius={24} stroke={color} strokeWidth={1.8} />
      <Text text={pieceText(type, side)} fontSize={36} fontFamily={PIECE_CONFIG.fontFamily}
        fill={color} x={-26} y={-25} width={52} height={52} align="center" verticalAlign="middle" />
    </Group>
  );
});

export function PieceLayer({ pieces, selectedPieceId, flipBoard }: {
  pieces: Piece[]; selectedPieceId?: string; flipBoard: boolean;
}) {
  return (
    <Layer name={LAYER_NAMES.pieces} listening={false}>
      {pieces.map(piece => {
        const point = getDisplayPos(piece.position.x, piece.position.y, flipBoard);
        return <Stone key={piece.id} {...gridToPixel(point.x, point.y)} type={piece.type}
          side={piece.color} selected={piece.id === selectedPieceId} />;
      })}
    </Layer>
  );
}
