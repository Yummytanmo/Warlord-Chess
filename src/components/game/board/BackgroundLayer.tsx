import { memo } from 'react';
import { Layer, Rect, Line, Text } from 'react-konva';
import { BOARD_WIDTH, BOARD_HEIGHT, COLORS, GRID_CONFIG, LAYER_NAMES, gridToPixel, PIECE_CONFIG } from './constants';

export const BackgroundLayer = memo(function BackgroundLayer() {
  const lines: number[][] = [];
  function line(x: number, y: number, x2: number, y2: number) {
    const a = gridToPixel(x, y);
    const b = gridToPixel(x2, y2);
    lines.push([a.x, a.y, b.x, b.y]);
  }
  for (let y = 0; y <= 9; y++) line(0, y, 8, y);
  for (let x = 0; x <= 8; x++) {
    line(x, 0, x, 4);
    line(x, 5, x, 9);
    if (x === 0 || x === 8) line(x, 4, x, 5);
  }
  for (const { from, to } of GRID_CONFIG.palaceLines) line(from.x, from.y, to.x, to.y);
  for (const row of [2, 3, 6, 7]) {
    for (const col of row === 2 || row === 7 ? [1, 7] : [0, 2, 4, 6, 8]) {
      const { x, y } = gridToPixel(col, row);
      for (const dx of [-1, 1]) {
        if (col + dx < 0 || col + dx > 8) continue;
        for (const dy of [-1, 1]) {
          lines.push([x + 14 * dx, y + 5 * dy, x + 5 * dx, y + 5 * dy, x + 5 * dx, y + 14 * dy]);
        }
      }
    }
  }
  return (
    <Layer name={LAYER_NAMES.background} listening={false}>
      <Rect width={BOARD_WIDTH} height={BOARD_HEIGHT}
        fillLinearGradientStartPoint={{ x: 0, y: 0 }} fillLinearGradientEndPoint={{ x: BOARD_WIDTH, y: BOARD_HEIGHT }}
        fillLinearGradientColorStops={[0, '#d79f61', .45, COLORS.background, 1, '#dfa868']} />
      <Rect x={34} y={34} width={572} height={642} stroke={COLORS.gridLine} strokeWidth={3} />
      {lines.map((points, i) => <Line key={i} points={points} stroke={COLORS.gridLine} strokeWidth={GRID_CONFIG.lineWidth} />)}
      {['楚 河', '汉 界'].map((text, i) => <Text key={text} x={40 + i * 280} y={321} width={280} height={70}
        text={text} align="center" verticalAlign="middle" fontSize={40} fontFamily={PIECE_CONFIG.fontFamily} fill={COLORS.riverText} />)}
    </Layer>
  );
});
