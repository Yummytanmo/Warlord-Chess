import { RuleContext } from './rules.js';

// 基础游戏实体类型定义

export interface Position {
  x: number;
  y: number;
}

export enum PieceType {
  KING = 'king',      // 将
  ADVISOR = 'advisor', // 士
  ELEPHANT = 'elephant', // 象
  HORSE = 'horse',    // 马
  CHARIOT = 'chariot', // 车
  CANNON = 'cannon',  // 炮
  PAWN = 'pawn'       // 兵
}

export enum PlayerColor {
  RED = 'red',
  BLACK = 'black'
}

export interface Piece {
  id: string;
  type: PieceType;
  color: PlayerColor;
  position: Position;
  isAlive: boolean;
  summoned?: boolean;
  converted?: boolean;
  origin?: Position;
  awaitingHome?: boolean;
}

export interface Player {
  id: string;
  color: PlayerColor;
  hero: Hero;
  pieces: Piece[];
  displayName?: string;
  isConnected?: boolean;
  deployed?: number;
  moonPair?: string[];
  awaitingReturn?: boolean;
  chengyePieceId?: string;
  kingLocked?: boolean;
  trophy?: PieceType;
}

// 武将系统类型定义
export interface Hero {
  id: string;
  name: string;
  skills: Skill[];
  awakened: boolean;
}

export enum SkillType {
  LOCKED = 'locked',      // 锁定技
  PASSIVE = 'passive',    // 被动技能
  ACTIVE = 'active',      // 主动技能
  LIMITED = 'limited',    // 限定技
  AWAKENING = 'awakening' // 觉醒技
}

export interface SkillTarget {
  option?: 'pawn' | 'original';
  pieceIds?: string[];
  position?: Position;
}

export interface Skill {
  id: string;
  name: string;
  type: SkillType;
  description: string;
  isUsed: boolean;
  canUse(): boolean;
  execute?(context: GameContext): SkillResult;
  applyRules?(context: RuleContext): void;
}

export interface GameContext {
  gameState: GameState;
  piece?: Piece;
  move?: Move;
  player?: Player;
  capturedPiece?: Piece;
}

export interface SkillResult {
  success: boolean;
  modifiedMove?: Move;
  gameStateChanges?: any; // Allow any structure for skill-specific changes
  message?: string;
}

// 游戏状态类型定义
export enum GamePhase {
  HERO_SELECTION = 'hero_selection',
  PLAYING = 'playing',
  GAME_OVER = 'game_over'
}

export interface TurnState {
  phase: 'normal' | 'extra_move' | 'force_move' | 'skill_interaction' | 'end';
  thenAct?: boolean;
  sourceSkillId?: string;
  requiredPieceId?: string; // ID of piece that MUST be moved
  bannedPieceTypes?: PieceType[]; // Types that CANNOT be moved
  remainingMoves: number;
  noCapture?: boolean;
}

export interface Move {
  from: Position;
  to: Position;
  piece: Piece;
  capturedPiece?: Piece;
  timestamp: number;
  isCheck?: boolean;
}

export interface Flower {
  color: PlayerColor;
  type: PieceType;
  position: Position;
  matures: number;
}

export type Decision = { color: PlayerColor } & (
  | { kind: 'sacrifice'; attackerId?: string }
  | { kind: 'discard'; type: PieceType }
  | { kind: 'plant' | 'bloom'; flower: Flower }
  | { kind: 'copy'; pieceId: string }
  | { kind: 'deploy'; left: number }
  | { kind: 'chengye' }
  | { kind: 'trophy' }
);

export type GameMode = 'warlord' | 'classic';

export interface GameState {
  // Rooms saved before the classic mode was introduced use warlord rules.
  mode?: GameMode;
  turnNumber?: number;
  turnOwner?: PlayerColor;
  decisions?: Decision[];
  flowers?: Flower[];
  // 花魂 and its 忠贞 copy are on the board but cannot act until the turn ends.
  restingPieceIds?: string[];
  heroRulesVersion?: 1 | 2;
  // Fixed at round start so restored rooms and their undo histories use the same rule.
  wenbieCost?: 1 | 2;
  // A restart creates a new round. Undo restores the prior action count, including skills and skips.
  roundId?: number;
  actionCount?: number;
  board: Board;
  players: [Player, Player];
  currentPlayer: PlayerColor;
  gamePhase: GamePhase;
  moveHistory: Move[];
  winner?: PlayerColor;
  endReason?: string;
  timedOut?: PlayerColor;

  canUndo?: boolean;
  notice?: string;
  inCheck?: boolean;
  turnState?: TurnState;

  // For Hanxin's markers
  markers?: Record<string, number>; // playerColor -> count
}

// 棋盘类型定义
export interface Board {
  grid: (Piece | null)[][];
  readonly BOARD_SIZE: { width: number; height: number };
  getPiece(position: Position): Piece | null;
  setPiece(position: Position, piece: Piece | null): void;
  isValidPosition(position: Position): boolean;
  isInPalace(position: Position, color: PlayerColor): boolean;
  hasRiverCrossed(position: Position, color: PlayerColor): boolean;
  getAllPieces(): Piece[];
  getPiecesByColor(color: PlayerColor): Piece[];
  clear(): void;
  clone(): Board;
  isPathBlocked(from: Position, to: Position): boolean;
  getDistance(from: Position, to: Position): number;
  isOnSameLine(pos1: Position, pos2: Position): boolean;
}

// 移动验证相关类型
export interface MoveValidationResult {
  isValid: boolean;
  reason?: string;
  kingUnsafe?: boolean;
}

export interface MoveValidator {
  validateMove(move: Move, gameState: GameState, ruleContext?: RuleContext): MoveValidationResult;
  getValidMoves?(piece: Piece, gameState: GameState, ruleContext?: RuleContext): Position[];
}

// 错误处理类型
export enum GameErrorType {
  INVALID_MOVE = "invalid_move",
  SKILL_NOT_AVAILABLE = "skill_not_available",
  GAME_STATE_INVALID = "game_state_invalid",
  HERO_NOT_FOUND = "hero_not_found",
  NETWORK_ERROR = "network_error"
}

export interface GameError {
  type: GameErrorType;
  message: string;
  context?: any;
}
