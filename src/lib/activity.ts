import type { PlayerColor } from '../types/game.js';
import type { Difficulty } from './ai/settings.js';

export const activityPath = '/api/activity';

export interface LocalMatch {
  id: string;
  mode: 'ai' | 'campaign' | 'local';
  red: string;
  black: string;
  human?: PlayerColor;
  difficulty?: Difficulty;
  moves: number;
  seconds: number;
  result?: PlayerColor | 'draw';
}

export interface Activity {
  identity: string;
  played: boolean;
  match?: LocalMatch;
}
