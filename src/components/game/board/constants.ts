export { pieceText } from '@/lib/pieceText';

// Board dimensions (in grid units)
export const BOARD_COLS = 9;
export const BOARD_ROWS = 10;

// Grid configuration
export const GRID_SIZE = 70; // Size of each grid cell in pixels
export const BOARD_PADDING = 40; // Padding around the board

// Calculated dimensions
export const BOARD_WIDTH = (BOARD_COLS - 1) * GRID_SIZE + BOARD_PADDING * 2;
export const BOARD_HEIGHT = (BOARD_ROWS - 1) * GRID_SIZE + BOARD_PADDING * 2;

export const COLORS = {
  gridLine: '#6a5a49',
  red: '#a32932', black: '#202b40', selection: '#a14d26', validMove: '#2d5498',
};

// Grid configuration
export const GRID_CONFIG = {
  lineWidth: 1.6,

  // Palace (九宫格) diagonal lines
  palaceLines: [
    // Black palace (top)
    { from: { x: 3, y: 0 }, to: { x: 5, y: 2 } },
    { from: { x: 5, y: 0 }, to: { x: 3, y: 2 } },
    // Red palace (bottom)
    { from: { x: 3, y: 7 }, to: { x: 5, y: 9 } },
    { from: { x: 5, y: 7 }, to: { x: 3, y: 9 } },
  ],
};

/**
 * Convert grid coordinates (0-8, 0-9) to canvas pixel coordinates
 */
export function gridToPixel(gridX: number, gridY: number): { x: number; y: number } {
  return {
    x: BOARD_PADDING + gridX * GRID_SIZE,
    y: BOARD_PADDING + gridY * GRID_SIZE,
  };
}

/**
 * Convert canvas pixel coordinates to grid coordinates
 */
export function pixelToGrid(pixelX: number, pixelY: number): { x: number; y: number } {
  const gridX = Math.round((pixelX - BOARD_PADDING) / GRID_SIZE);
  const gridY = Math.round((pixelY - BOARD_PADDING) / GRID_SIZE);

  // Clamp to valid board range
  return {
    x: Math.max(0, Math.min(BOARD_COLS - 1, gridX)),
    y: Math.max(0, Math.min(BOARD_ROWS - 1, gridY)),
  };
}

/**
 * Check if grid coordinates are within board bounds
 */
export function isValidGridPosition(x: number, y: number): boolean {
  return x >= 0 && x < BOARD_COLS && y >= 0 && y < BOARD_ROWS;
}

/**
 * Get display position based on board flip state
 * If flipped (Black player view), rotates the board 180 degrees
 */
export function getDisplayPos(x: number, y: number, flip: boolean): { x: number; y: number } {
  if (flip) {
    return {
      x: BOARD_COLS - 1 - x,
      y: BOARD_ROWS - 1 - y,
    };
  }
  return { x, y };
}
