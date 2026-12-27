import type { GameAction } from '../lib/multiplayer/protocol.js';
import type { ChatSnapshot } from '../lib/multiplayer/chat.js';
import type { Clock, TimeControl } from '../lib/multiplayer/clock.js';
import type { PieceSkin } from '../lib/player.js';
import type { Board, GameMode, GameState, Hero, Player, PlayerColor, Skill } from './game.js';

export const ROOM_PATH = '/api/room';
export const matchLifetime = 24 * 60 * 60_000;
export const recallMinutes = 10;
export const requestNames = {
  draw: '提和',
  undo: '悔棋',
  restart: '重新开始',
  reselect: '重选武将',
  swap: '换边',
} as const;
export type RequestKind = keyof typeof requestNames;

export type { GameAction };
export type BoardAction = Extract<GameAction, { type: 'move' | 'skill' | 'skip' }>;

export interface RoomSettings {
  mode?: GameMode;
  allowSpectators?: boolean;
  watchFirst?: boolean;
  color: PlayerColor;
  timeControl: TimeControl;
}

type SkillData = Omit<Skill, 'canUse' | 'execute' | 'applyRules'>;
type PlayerData = Omit<Player, 'hero'> & {
  hero: Omit<Hero, 'skills'> & { skills: SkillData[] };
};
export type GameSnapshot = Omit<GameState, 'board' | 'players'> & {
  board: Pick<Board, 'grid'>;
  players: [PlayerData, PlayerData];
};

export interface RoomView {
  roundKey?: string;
  // The current round's accepted board actions. Older servers omit this field.
  actions?: BoardAction[];
  lobby?: boolean;
  allowSpectators?: boolean;
  clock?: Clock;
  revision: number;
  code?: string;
  reply?: { kind: RequestKind; accepted: boolean; from: PlayerColor; revision: number };
  id: string;
  status: 'waiting' | 'active' | 'ended';
  players: { color: PlayerColor; displayName: string; isConnected: boolean; ready?: boolean; pieceSkin?: PieceSkin }[];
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

export type HeroPreviews = Partial<Record<PlayerColor, string>>;

export type RoomResult =
  | { success: true; yourColor: PlayerColor | null; room?: RoomView; previews?: HeroPreviews; realtime?: RealtimeConfig; chat?: ChatSnapshot;
      recall?: { token: string; expiresAt: number }; summary?: { hero: string; moves: number } }
  | { success: false; error: string; canSpectate?: boolean };

export interface Identity {
  sessionId: string;
  displayName?: string;
}
