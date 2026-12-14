import { PieceType, PlayerColor } from '@/types/game';

/**
 * Visual constants for the Konva-based board
 */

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
  background: '#f5deb3', gridLine: '#794927', riverText: '#633617',
  red: '#ac2519', black: '#202d2c', selection: '#c46b0c', validMove: '#227764',
};
export const PIECE_CONFIG = { radius: 29, fontFamily: 'Brush, KaiTi, serif' };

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

// Layer names for organization
export const LAYER_NAMES = {
  background: 'background-layer',
  grid: 'grid-layer',
  highlights: 'highlights-layer',
  pieces: 'pieces-layer',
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

export const pieceText = (type: PieceType, color: PlayerColor): string => {
  const pieceNames = {
    [PieceType.KING]: color === PlayerColor.RED ? '帅' : '将',
    [PieceType.ADVISOR]: color === PlayerColor.RED ? '仕' : '士',
    [PieceType.ELEPHANT]: color === PlayerColor.RED ? '相' : '象',
    [PieceType.HORSE]: '马',
    [PieceType.CHARIOT]: '车',
    [PieceType.CANNON]: '炮',
    [PieceType.PAWN]: color === PlayerColor.RED ? '兵' : '卒',
  };
  return pieceNames[type];
};
