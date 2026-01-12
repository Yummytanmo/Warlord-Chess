/**
 * Theme and color constants for the game
 * Shared across web and mobile platforms
 */

export interface ColorScheme {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  success: string;
  warning: string;
  error: string;
}

/**
 * Light theme colors
 */
export const lightTheme: ColorScheme = {
  primary: '#c41e3a',      // Red (China)
  secondary: '#1a1a1a',    // Black
  accent: '#d4af37',       // Gold
  background: '#f5f5dc',   // Beige
  surface: '#ffffff',
  text: '#1a1a1a',
  textSecondary: '#666666',
  border: '#cccccc',
  success: '#22c55e',
  warning: '#f59e0b',
  error: '#ef4444'
};

/**
 * Dark theme colors
 */
export const darkTheme: ColorScheme = {
  primary: '#ef4444',
  secondary: '#e5e5e5',
  accent: '#fbbf24',
  background: '#1a1a1a',
  surface: '#2d2d2d',
  text: '#f5f5dc',
  textSecondary: '#a3a3a3',
  border: '#404040',
  success: '#22c55e',
  warning: '#f59e0b',
  error: '#ef4444'
};

/**
 * Chess piece colors
 */
export const pieceColors = {
  red: {
    primary: '#c41e3a',
    secondary: '#8b0000',
    text: '#ffffff'
  },
  black: {
    primary: '#1a1a1a',
    secondary: '#333333',
    text: '#ffffff'
  }
};

/**
 * Board colors
 */
export const boardColors = {
  light: '#f0d9b5',
  dark: '#b58863',
  highlight: 'rgba(255, 255, 0, 0.5)',
  validMove: 'rgba(0, 255, 0, 0.3)',
  lastMove: 'rgba(255, 255, 0, 0.3)'
};
