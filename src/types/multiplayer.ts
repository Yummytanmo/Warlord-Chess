import type { GameAction } from '../lib/multiplayer/protocol.js';
import type { Board, GameState, Hero, Player, PlayerColor, Skill } from './game.js';

export const SOCKET_PATH = '/api/socket/io';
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
  id: string;
  status: 'waiting' | 'active' | 'ended';
  players: { color: PlayerColor; displayName: string; isConnected: boolean }[];
  gameState: GameSnapshot;
  availableSkillIds: string[];
  pending?: { kind: RequestKind; from: PlayerColor };
}

export type Result = { success: true } | { success: false; error: string };
export type RoomResult =
  | { success: true; room: RoomView; yourColor: PlayerColor }
  | { success: false; error: string };

export interface Identity {
  sessionId: string;
  displayName?: string;
}

export interface ClientEvents {
  'room:create': (player: Identity, ack: (response: RoomResult) => void) => void;
  'room:join': (player: Identity & { roomId: string }, ack: (response: RoomResult) => void) => void;
  'game:action': (action: GameAction, ack: (response: Result) => void) => void;
}

export interface ServerEvents {
  'room:update': (room: RoomView) => void;
  'game:response': (response: { kind: RequestKind; accepted: boolean }) => void;
}
