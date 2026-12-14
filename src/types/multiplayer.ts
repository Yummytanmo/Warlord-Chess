import type { GameAction } from '../lib/multiplayer/protocol.js';
import type { Board, GameState, Hero, Player, PlayerColor, Skill } from './game.js';

export const ROOM_PATH = '/api/room';
export const requestNames = {
  draw: '提和',
  undo: '悔棋',
  restart: '重新开始',
  reselect: '重选武将',
} as const;
export type RequestKind = keyof typeof requestNames;

export type { GameAction };

type SkillData = Omit<Skill, 'canUse' | 'execute' | 'applyRules'>;
type PlayerData = Omit<Player, 'hero'> & {
  hero: Omit<Hero, 'skills'> & { skills: SkillData[] };
};
export type GameSnapshot = Omit<GameState, 'board' | 'players'> & {
  board: Pick<Board, 'grid'>;
  players: [PlayerData, PlayerData];
};

export interface RoomView {
  revision: number;
  code?: string;
  reply?: { kind: RequestKind; accepted: boolean; from: PlayerColor; revision: number };
  id: string;
  status: 'waiting' | 'active' | 'ended';
  players: { color: PlayerColor; displayName: string; isConnected: boolean }[];
  gameState: GameSnapshot;
  availableSkillIds: string[];
  pending?: { kind: RequestKind; from: PlayerColor };
}

export type Result = { success: true } | { success: false; error: string };
export interface RealtimeConfig {
  url: string;
  key: string;
  topic: string;
}

export type RoomResult =
  | { success: true; yourColor: PlayerColor; room?: RoomView; realtime?: RealtimeConfig }
  | { success: false; error: string };

export interface Identity {
  sessionId: string;
  displayName?: string;
}
