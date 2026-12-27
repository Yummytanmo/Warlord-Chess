import { memo, useLayoutEffect, useRef } from 'react';
import { BOARD_HEIGHT, BOARD_WIDTH, COLORS, GRID_CONFIG, gridToPixel } from './constants';

const ripples = `
  M-65 7 Q-45 9 -29 0 C-19 -6 -11 -7 -1 -2 S18 5 32 -3 Q45 -10 61 -9
  M-54 12 Q-39 12 -24 4 C-13 -2 -7 1 3 4 S21 9 35 1 Q46 -6 53 -4
  M-40 -3 Q-34 -3 -25 -9 C-15 -15 -7 -14 1 -9 Q14 -2 25 -6
  M-14 6 Q-10 5 2 10 Q16 16 32 9
`;

function drawGrid(canvas: HTMLCanvasElement, width: number, height: number) {
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / BOARD_WIDTH, canvas.height / BOARD_HEIGHT);
  ctx.strokeStyle = COLORS.gridLine;
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, 572, 642);
  ctx.lineWidth = GRID_CONFIG.lineWidth;
  ctx.beginPath();
  function line(x: number, y: number, x2: number, y2: number) {
    const a = gridToPixel(x, y);
    const b = gridToPixel(x2, y2);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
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
          ctx.moveTo(x + 14 * dx, y + 5 * dy);
          ctx.lineTo(x + 5 * dx, y + 5 * dy);
          ctx.lineTo(x + 5 * dx, y + 14 * dy);
        }
      }
    }
  }
  ctx.stroke();
}

function River() {
  return <div className="board-river">
    <span aria-hidden>楚 河</span>
    <svg aria-hidden viewBox="-66 -18 132 36">
      <path d={ripples} fill="none" stroke="#776b5654" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
    <span aria-hidden>汉 界</span>
  </div>;
}

export const BackgroundLayer = memo(function BackgroundLayer() {
  const grid = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = grid.current!;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      drawGrid(canvas, contentRect.width, contentRect.height);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  return <>
    <canvas className="board-grid" aria-hidden ref={grid} />
    <River />
  </>;
});
