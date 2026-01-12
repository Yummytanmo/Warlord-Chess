# Data Model: Android Platform Migration

**Feature**: Android Platform Migration
**Date**: 2026-01-12
**Status**: ✅ Complete

## Overview

This document defines the data entities, state transitions, and validation rules for the Warlord Chess Android application. These entities are shared between Web and Android platforms through TypeScript packages.

---

## Core Entities

### 1. PlayerProfile

Represents a user account with statistics and preferences.

**Type Definition**:
```typescript
interface PlayerProfile {
  // Identity
  playerId: string;              // UUID
  displayName: string;           // Player-chosen name (1-20 chars)
  avatar: AvatarOption;          // Selected avatar
  createdAt: Date;               // Account creation timestamp

  // Statistics
  stats: {
    gamesPlayed: number;         // Total games completed
    wins: number;                // Games won
    losses: number;              // Games lost
    draws: number;               // Games drawn
    winRate: number;             // Calculated: wins / gamesPlayed
    winStreak: number;           // Current win streak
    longestWinStreak: number;    // Best streak achieved
  };

  // Hero Statistics
  heroStats: Map<HeroId, HeroStats>;

  // Achievements
  achievements: Achievement[];

  // Preferences
  preferences: PlayerPreferences;

  // Match History
  matchHistory: MatchRecord[];    // Last 50 matches (max)
}

interface AvatarOption {
  id: string;
  type: 'preset' | 'custom';
  url: string;
}

interface HeroStats {
  heroId: HeroId;
  timesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
}

interface PlayerPreferences {
  language: 'zh-CN' | 'en-US';
  theme: 'light' | 'dark' | 'auto';
  soundEnabled: boolean;
  musicEnabled: boolean;
  soundVolume: number;           // 0-100
  musicVolume: number;           // 0-100
  hapticFeedback: boolean;
  fontSize: 'small' | 'medium' | 'large';
  highContrast: boolean;
}

interface Achievement {
  achievementId: string;
  title: string;
  description: string;
  unlockedAt: Date;
  icon: string;
}
```

**State Transitions**:
```
[New Account] → Update Stats → Update Preferences → Unlock Achievement
     ↓              ↓               ↓                  ↓
  Create      Win/Loss Game    Change Settings    Earn Achievement
```

**Validation Rules**:
- `displayName`: 1-20 characters, no profanity filter
- `soundVolume`, `musicVolume`: 0-100 range
- `matchHistory`: Maximum 50 records (FIFO)
- `winRate`: Auto-calculated, read-only

**Storage Location**: `AsyncStorage` (MMKV) on Android, `localStorage` on Web

---

### 2. GameRoom

Represents an online multiplayer session.

**Type Definition**:
```typescript
interface GameRoom {
  // Room Identity
  roomId: string;                // 8-character room code
  createdAt: Date;

  // Players
  hostPlayerId: string;
  guestPlayerId: string | null;  // null if waiting for player

  // Game State
  status: RoomStatus;
  selectedHeroes: {
    red: HeroId | null;
    black: HeroId | null;
  };

  // Game Session
  gameState: GameState | null;   // null if not started

  // Connection Status
  connections: {
    host: 'connected' | 'disconnected' | 'reconnecting';
    guest: 'connected' | 'disconnected' | 'reconnecting';
  };

  // Metadata
  lastActivityAt: Date;
}

type RoomStatus = 'waiting' | 'selecting_heroes' | 'in_progress' | 'completed' | 'abandoned';
```

**State Transitions**:
```
[waiting] → [selecting_heroes] → [in_progress] → [completed]
    ↓             ↓                    ↓              ↓
Create Room   Player Joins   Heroes Selected   Game Ended
                                  ↓
                            [abandoned]
                            Player Disconnects (>30s)
```

**Validation Rules**:
- `roomId`: Must be unique, alphanumeric, 8 characters
- `hostPlayerId`: Required, cannot be null
- `guestPlayerId`: Required once game starts
- `selectedHeroes`: Both required before `in_progress`
- `lastActivityAt`: Updated on every action (timeout: 5 minutes)

**Storage Location**: Server-side (in-memory or Redis)

---

### 3. GameState

Represents the current chess game state.

**Type Definition**:
```typescript
interface GameState {
  // Game Phase
  phase: GamePhase;

  // Board Configuration
  board: Board;                  // 9x10 grid with pieces

  // Turn Management
  currentTurn: PlayerColor;
  turnCount: number;             // Total moves made

  // Heroes
  heroes: {
    red: HeroId;
    black: HeroId;
  };

  // Skill System
  skillState: SkillState;

  // Game Status
  checkStatus: CheckStatus;
  checkmateStatus: CheckmateStatus | null;

  // Move History
  moveHistory: Move[];

  // Timer (optional, for timed games)
  timer: {
    red: number | null;          // Remaining seconds (null = untimed)
    black: number | null;
    lastTick: Date;
  } | null;
}

type GamePhase = 'hero_selection' | 'playing' | 'game_over';

type PlayerColor = 'red' | 'black';

type CheckStatus = 'none' | 'red' | 'black' | 'both';  // Which king is in check

interface CheckmateStatus {
  winner: PlayerColor | 'draw';
  reason: 'checkmate' | 'stalemate' | 'resignation' | 'timeout';
}

interface Board {
  pieces: Map<string, Piece>;     // Key: "row,col", Value: Piece
}

interface Piece {
  id: string;
  type: PieceType;
  color: PlayerColor;
  position: Position;
  hasMoved: boolean;              // For castling/en passant rules
}

type PieceType =
  | 'general'  // 将/帅
  | 'advisor'  // 士
  | 'elephant' // 象/相
  | 'horse'    // 马
  | 'chariot'  // 车
  | 'cannon'   // 炮
  | 'soldier'; // 兵/卒

interface Position {
  row: number;  // 0-9
  col: number;  // 0-8
}

interface SkillState {
  red: {
    availableSkills: HeroSkill[];
    cooldowns: Map<SkillId, number>;  // Remaining turns
    activeEffects: ActiveEffect[];
  };
  black: {
    availableSkills: HeroSkill[];
    cooldowns: Map<SkillId, number>;
    activeEffects: ActiveEffect[];
  };
}

interface HeroSkill {
  skillId: SkillId;
  heroId: HeroId;
  name: string;
  description: string;
  type: 'passive' | 'active' | 'ultimate';
  cooldown: number;  // Turns
  currentCooldown: number;
}

interface ActiveEffect {
  effectId: string;
  skillId: SkillId;
  playerId: PlayerColor;
  type: string;
  expiresAt: Date;  // or after N turns
  data: unknown;    // Effect-specific data
}
```

**State Transitions**:
```
[hero_selection] → [playing] → [game_over]
       ↓               ↓           ↓
   Select Heroes   Make Move   Game Won/Draw
                        ↓
                  [check] (intermediate state)
                        ↓
                  Player must respond
```

**Validation Rules**:
- `board.pieces`: Max 32 pieces (16 per color)
- `currentTurn`: Alternates after each move
- `skillState.cooldowns`: Decremented each turn, min 0
- `moveHistory`: Unlimited (but typically < 200 moves per game)
- `timer`: If present, decrement triggers `timeout` on 0

---

### 4. Move

Represents a single move action in the game.

**Type Definition**:
```typescript
interface Move {
  // Move Identity
  moveId: string;                // UUID
  timestamp: Date;

  // Player
  player: PlayerColor;

  // Piece Movement
  from: Position;
  to: Position;
  piece: Piece;

  // Capture
  capturedPiece: Piece | null;

  // Skill Usage
  skillUsed: SkillUsage | null;

  // Game Impact
  result: MoveResult;

  // Metadata
  notation: string;              // Algebraic notation: "车二平五"
  duration: number;              // Time taken for this move (seconds)
}

interface SkillUsage {
  skillId: SkillId;
  target?: Position | Piece;     // Skill target if applicable
  effect: unknown;               // Effect-specific data
}

type MoveResult =
  | 'normal'                    // Regular move
  | 'capture'                   // Captured opponent piece
  | 'check'                     // Put opponent in check
  | 'checkmate'                 // Game won by checkmate
  | 'skill_effect';             // Move modified by skill
```

**Validation Rules**:
- `from` and `to`: Must be valid board positions (0-9, 0-8)
- `piece`: Must exist at `from` position
- `player`: Must match piece color
- `timestamp`: Must be monotonically increasing
- `notation`: Must follow Chinese chess notation standards

**Storage Location**: In-memory during game, persisted to `matchHistory` after game

---

### 5. Hero

Represents a playable hero with unique skills.

**Type Definition**:
```typescript
interface Hero {
  heroId: HeroId;
  name: {
    zh: string;
    en: string;
  };
  title: string;                 // E.g., "西楚霸王"
  description: string;

  // Skills
  skills: HeroSkill[];

  // Visuals
  portrait: {
    light: string;               // Image URL for light theme
    dark: string;                // Image URL for dark theme
  };

  // Lore
  era: 'Chu-Han Contention';
  biography: string;
}

type HeroId =
  | 'xiangyu'    // 项羽
  | 'liubang'    // 刘邦
  | 'hanxin'     // 韩信
  | 'xiaohe'     // 萧何
  | 'zhangliang' // 张良
  | 'fankui';    // 樊哙

interface HeroSkill {
  skillId: SkillId;
  name: {
    zh: string;
    en: string;
  };
  description: {
    zh: string;
    en: string;
  };
  type: 'passive' | 'active' | 'ultimate';
  cooldown: number;              // 0 for passive skills
  icon: string;                  // Icon URL
}

type SkillId =
  | 'xiangyu_domineering'         // 霸王别姬
  | 'liubang_recruit'             // 招贤纳士
  | 'hanxin_ambush'               // 暗度陈仓
  | 'xiaohe_support'              // 萧何月下
  | 'zhangliang_strategy'         // 运筹帷幄
  | 'fankui_protect';             // 鸿门护主
```

**Hero Skill Details**:

| Hero | Skill Type | Skill Name | Cooldown |
|------|-----------|-----------|----------|
| 项羽 | Ultimate | 霸王别姬 | 5 turns |
| 刘邦 | Active | 招贤纳士 | 3 turns |
| 韩信 | Active | 暗度陈仓 | 4 turns |
| 萧何 | Passive | 萧何月下 | 0 (passive) |
| 张良 | Active | 运筹帷幄 | 3 turns |
| 樊哙 | Active | 鸿门护主 | 2 turns |

**Validation Rules**:
- `heroId`: Must be one of 6 predefined heroes
- `skills`: Each hero has 1-3 skills
- `cooldown`: 0-10 turns range

**Storage Location**: Static data (hardcoded in `packages/ui-constants/src/heroes.ts`)

---

### 6. MatchRecord

Represents a completed game for history tracking.

**Type Definition**:
```typescript
interface MatchRecord {
  matchId: string;               // UUID
  timestamp: Date;

  // Players
  players: {
    red: {
      playerId: string;
      displayName: string;
      heroId: HeroId;
    };
    black: {
      playerId: string;
      displayName: string;
      heroId: HeroId;
    };
  };

  // Game Outcome
  outcome: MatchOutcome;

  // Game Statistics
  stats: {
    duration: number;            // Game duration in seconds
    moveCount: number;
    resignation: boolean;
    timeout: boolean;
  };

  // Game State Snapshot
  finalState: {
    board: Board;
    moveHistory: Move[];
  };

  // Match Type
  mode: 'local' | 'online' | 'ai';

  // AI Difficulty (if AI match)
  aiDifficulty?: 'easy' | 'medium' | 'hard';
}

type MatchOutcome =
  | { winner: 'red'; reason: 'checkmate' | 'resignation' | 'timeout' }
  | { winner: 'black'; reason: 'checkmate' | 'resignation' | 'timeout' }
  | { winner: 'draw'; reason: 'stalemate' | 'agreement' | 'repetition' };
```

**Validation Rules**:
- `matchId`: Unique UUID
- `timestamp`: Must be in past
- `moveCount`: Must be >= 1 (minimum 1 move)
- `duration`: Must be >= 1 second

**Storage Location**: `AsyncStorage` (local), optionally synced to server (future feature)

---

## Relationships

```mermaid
erDiagram
    PlayerProfile ||--o{ MatchRecord : "has"
    PlayerProfile ||--o{ HeroStats : "tracks"
    PlayerProfile }o--|| Hero : "uses"

    GameRoom ||--|| PlayerProfile : "hosted by"
    GameRoom }o--|| PlayerProfile : "joined by"
    GameRoom ||--|| GameState : "contains"

    GameState ||--o{ Move : "contains"
    GameState ||--|| Hero : "red hero"
    GameState ||--|| Hero : "black hero"
    GameState }o--o{ HeroSkill : "uses"

    MatchRecord ||--|| Hero : "red used"
    MatchRecord ||--|| Hero : "black used"
    MatchRecord ||--o{ Move : "contains"

    Hero ||--o{ HeroSkill : "has"
```

**Relationship Rules**:

1. **PlayerProfile → MatchRecord**: One-to-many (max 50 stored)
2. **PlayerProfile → HeroStats**: One-to-many (one stat per hero)
3. **GameRoom → GameState**: One-to-one
4. **GameState → Move**: One-to-many (moves accumulate during game)
5. **Hero → HeroSkill**: One-to-many (1-3 skills per hero)
6. **MatchRecord → Hero**: Many-to-many (each match has 2 heroes)

---

## State Machines

### Game Lifecycle State Machine

```
[HERO_SELECTION]
    ↓
    | Both players select heroes
    ↓
[PLAYING]
    ↓
    |
    ├─→ [CHECK] ──┐
    |              | (player responds)
    └──────────────┘
    ↓
    | (checkmate / resignation / timeout)
    ↓
[GAME_OVER]
```

### Room State Machine

```
[WAITING]
    ↓
    | Second player joins
    ↓
[SELECTING_HEROES]
    ↓
    | Both heroes selected
    ↓
[IN_PROGRESS]
    ↓
    | (game ends / timeout / disconnect)
    ↓
[COMPLETED] or [ABANDONED]
```

### Turn State Machine

```
[RED_TURN]
    ↓
    | (move made)
    ↓
[VALIDATING_MOVE]
    ↓
    | (valid?) → YES → [BLACK_TURN]
    |          └→ NO → [RED_TURN] (reject)
```

---

## Validation Functions

### Core Validation Rules

```typescript
// Move Validation
function validateMove(
  board: Board,
  move: Move,
  player: PlayerColor
): ValidationResult {
  // 1. Piece exists at source position
  // 2. Piece belongs to current player
  // 3. Destination is valid for piece type
  // 4. Path is not blocked (except cannon)
  // 5. Move does not leave own king in check (suicide prevention)
  // 6. Kings do not face each other directly (flying general rule)
}

// Skill Validation
function canActivateSkill(
  skill: HeroSkill,
  gameState: GameState,
  player: PlayerColor
): boolean {
  // 1. Skill is not on cooldown
  // 2. Skill conditions are met (e.g., specific board state)
  // 3. It's the player's turn (for active skills)
}

// Hero Selection Validation
function validateHeroSelection(
  heroes: { red: HeroId | null; black: HeroId | null }
): boolean {
  // 1. Both heroes selected (not null)
  // 2. Heroes are different (can't both be same hero)
}

// Room Join Validation
function canJoinRoom(
  room: GameRoom,
  playerId: string
): { canJoin: boolean; reason?: string } {
  // 1. Room status is 'waiting'
  // 2. Player is not already in room
  // 3. Room is not full (2 players max)
}
```

---

## Persistence Strategy

### Local Storage (AsyncStorage / MMKV)

**Keys**:
```typescript
const STORAGE_KEYS = {
  PLAYER_PROFILE: '@warlord_chess:profile',
  MATCH_HISTORY: '@warlord_chess:history',  // Array of MatchRecord
  PREFERENCES: '@warlord_chess:preferences',
  ACHIEVEMENTS: '@warlord_chess:achievements',
} as const;
```

**Schema**:
```typescript
// Root storage object
interface LocalStorage {
  '@warlord_chess:profile': PlayerProfile;
  '@warlord_chess:history': MatchRecord[];
  '@warlord_chess:preferences': PlayerPreferences;
  '@warlord_chess:achievements': Achievement[];
}
```

**Write Strategy**:
```typescript
// Throttled writes (debounce 500ms)
function saveProfile(profile: PlayerProfile): void {
  storage.set(STORAGE_KEYS.PLAYER_PROFILE, JSON.stringify(profile));
}

// Append to history (max 50)
function addMatchToHistory(match: MatchRecord): void {
  const history = getMatchHistory();
  const updated = [match, ...history].slice(0, 50);
  storage.set(STORAGE_KEYS.MATCH_HISTORY, JSON.stringify(updated));
}
```

### Server-Side Storage (Optional - Redis)

**For production multiplayer scaling**:
```typescript
// Redis schema (if using Redis)
interface RedisSchema {
  `room:${roomId}`: GameRoom;              // TTL: 1 hour
  `room:${roomId}:state`: GameState;       // TTL: 1 hour
  `player:${playerId}:profile`: PlayerProfile;
  `player:${playerId}:history`: MatchRecord[];
}
```

---

## Migration Considerations

### From Web to Android

**No Data Migration Required**:
- Both platforms use identical TypeScript types
- Shared `packages/` ensure type consistency
- AsyncStorage and localStorage have same schema

**Cross-Platform Profile Sync** (Future Feature):
```typescript
// Optional: Sync profile to server
interface SyncableProfile {
  local: PlayerProfile;     // AsyncStorage
  server: PlayerProfile;    // REST API
  lastSync: Date;
}

function syncProfile(): Promise<void> {
  // GET /api/profile → merge with local
  // POST /api/profile → push local changes
}
```

---

## Versioning

### Data Model Versioning

**Current Version**: `1.0.0`

**Migration Strategy**:
```typescript
const DATA_MODEL_VERSION = '1.0.0';

interface VersionedData {
  version: string;
  data: unknown;
}

function migrateData(oldData: VersionedData): VersionedData {
  switch (oldData.version) {
    case '0.9.0':
      // Migrate from 0.9.0 to 1.0.0
      return migrate_v090_to_v100(oldData);
    case '1.0.0':
      return oldData;  // No migration needed
    default:
      throw new Error(`Unsupported version: ${oldData.version}`);
  }
}
```

---

## Next Steps

1. ✅ Data model defined
2. 📋 Generate API contracts (see [contracts/](./contracts/))
3. 📋 Create validation functions in `packages/game-core/`
4. ⏳ Implement TypeScript types in shared packages
5. ⏳ Generate implementation tasks via `/speckit.tasks`

---

**Document Version**: 1.0
**Last Updated**: 2026-01-12
**Status**: ✅ Complete
