# Socket.IO Events Contract

**Version**: 1.0.0
**Last Updated**: 2026-01-12
**Platforms**: Web, Android

## Overview

This document defines the Socket.IO event contract for multiplayer gameplay. Both Web and Android clients use these same events, ensuring protocol compatibility across platforms.

---

## Connection Events

### Client → Server

#### `connect`

**Description**: Automatic connection event
**Direction**: Client → Server (automatic via socket.io-client)

**Emits**: `connect` (built-in)
**Receives**: None

---

### Server → Client

#### `connection`

**Description**: Server acknowledges successful connection
**Direction**: Server → Client (automatic via Socket.IO)

**Emits**: `connection` (built-in)
**Payload**: None

---

#### `disconnect`

**Description**: Server or client disconnected
**Direction**: Bidirectional (automatic via Socket.IO)

**Emits**: `disconnect` (built-in)
**Payload**:
```typescript
interface DisconnectReason {
  reason: 'io server disconnect' |
          'io client disconnect' |
          'ping timeout' |
          'transport close' |
          'transport error';
}
```

---

## Room Management Events

### Client → Server

#### `createRoom`

**Description**: Create a new game room
**Direction**: Client → Server

**Emits**:
```typescript
interface CreateRoomRequest {
  sessionId: string;      // Unique session identifier (UUID)
  displayName: string;    // Player's display name (1-20 chars)
}
```

**Server Response** → `roomCreated` (success) or `error` (failure)

---

#### `joinRoom`

**Description**: Join an existing room by room code
**Direction**: Client → Server

**Emits**:
```typescript
interface JoinRoomRequest {
  roomId: string;         // 8-character room code
  sessionId: string;      // Unique session identifier (UUID)
  displayName: string;    // Player's display name (1-20 chars)
}
```

**Server Response** → `roomJoined` (success) or `error` (failure)

---

#### `leaveRoom`

**Description**: Leave the current room
**Direction**: Client → Server

**Emits**:
```typescript
interface LeaveRoomRequest {
  roomId: string;
  sessionId: string;
}
```

**Server Response** → `roomLeft` (success)

---

### Server → Client

#### `roomCreated`

**Description**: Room successfully created
**Direction**: Server → Client (creator)

**Emits**:
```typescript
interface RoomCreatedResponse {
  success: true;
  room: {
    id: string;           // Room ID (8 chars)
    hostPlayerId: string;
    status: 'waiting';
    createdAt: Date;
  };
}
```

---

#### `roomJoined`

**Description**: Successfully joined a room
**Direction**: Server → Client (joining player)

**Emits**:
```typescript
interface RoomJoinedResponse {
  success: true;
  room: {
    id: string;
    hostPlayerId: string;
    guestPlayerId: string;
    status: 'waiting' | 'selecting_heroes';
    players: {
      host: { displayName: string; isConnected: boolean };
      guest: { displayName: string; isConnected: boolean };
    };
  };
}
```

**Also broadcasts** to other players in room → `playerJoined`

---

#### `playerJoined`

**Description**: New player joined the room
**Direction**: Server → Client (other players in room)

**Emits**:
```typescript
interface PlayerJoinedEvent {
  playerId: string;
  displayName: string;
  roomId: string;
  timestamp: Date;
}
```

---

#### `roomLeft`

**Description**: Player left the room
**Direction**: Server → Client (player who left)

**Emits**:
```typescript
interface RoomLeftResponse {
  success: true;
  roomId: string;
}
```

**Also broadcasts** to other players → `playerLeft`

---

#### `playerLeft`

**Description**: Player left the room
**Direction**: Server → Client (other players in room)

**Emits**:
```typescript
interface PlayerLeftEvent {
  playerId: string;
  displayName: string;
  roomId: string;
  timestamp: Date;
}
```

---

#### `roomError`

**Description**: Room operation failed
**Direction**: Server → Client

**Emits**:
```typescript
interface RoomErrorResponse {
  success: false;
  error: string;
  code: 'ROOM_NOT_FOUND' |
        'ROOM_FULL' |
        'ALREADY_IN_ROOM' |
        'INVALID_ROOM_CODE';
}
```

---

## Hero Selection Events

### Client → Server

#### `selectHero`

**Description**: Player selects their hero
**Direction**: Client → Server

**Emits**:
```typescript
interface SelectHeroRequest {
  roomId: string;
  sessionId: string;
  heroId: HeroId;
}

type HeroId =
  | 'xiangyu'
  | 'liubang'
  | 'hanxin'
  | 'xiaohe'
  | 'zhangliang'
  | 'fankui';
```

**Server Response** → `heroSelected` (success) or `error` (failure)

---

### Server → Client

#### `heroSelected`

**Description**: Player selected their hero
**Direction**: Server → Client (all players in room)

**Emits**:
```typescript
interface HeroSelectedEvent {
  playerId: string;
  playerName: string;
  heroId: HeroId;
  playerColor: 'red' | 'black';  // Assigned by server
  roomId: string;
}
```

---

#### `gameStarted`

**Description**: Both players selected heroes, game begins
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface GameStartedEvent {
  roomId: string;
  gameState: GameState;
  players: {
    red: { playerId: string; displayName: string; heroId: HeroId };
    black: { playerId: string; displayName: string; heroId: HeroId };
  };
}
```

---

## Gameplay Events

### Client → Server

#### `makeMove`

**Description**: Player makes a move
**Direction**: Client → Server

**Emits**:
```typescript
interface MakeMoveRequest {
  roomId: string;
  sessionId: string;
  move: {
    from: Position;
    to: Position;
    piece: Piece;
    skillUsed?: SkillUsage;
  };
}

interface Position {
  row: number;  // 0-9
  col: number;  // 0-8
}

interface Piece {
  id: string;
  type: PieceType;
  color: 'red' | 'black';
}

type PieceType =
  | 'general'
  | 'advisor'
  | 'elephant'
  | 'horse'
  | 'chariot'
  | 'cannon'
  | 'soldier';

interface SkillUsage {
  skillId: string;
  target?: Position | Piece;
}
```

**Server Response** → `moveAccepted` (success) or `moveRejected` (failure)

---

#### `activateSkill`

**Description**: Player activates a hero skill
**Direction**: Client → Server

**Emits**:
```typescript
interface ActivateSkillRequest {
  roomId: string;
  sessionId: string;
  skillId: string;
  target?: Position | Piece;
}
```

**Server Response** → `skillActivated` (success) or `error` (failure)

---

### Server → Client

#### `moveAccepted`

**Description**: Move accepted by server
**Direction**: Server → Client (player who made move)

**Emits**:
```typescript
interface MoveAcceptedResponse {
  success: true;
  move: Move;
  gameState: GameState;
}
```

**Also broadcasts** to opponent → `opponentMoved`

---

#### `moveRejected`

**Description**: Move rejected by server (illegal move)
**Direction**: Server → Client (player who attempted move)

**Emits**:
```typescript
interface MoveRejectedResponse {
  success: false;
  error: string;
  code: 'ILLEGAL_MOVE' |
        'NOT_YOUR_TURN' |
        'WOULD_LEAVE_KING_IN_CHECK' |
        'GAME_OVER';
  move: Move;  // The rejected move
}
```

---

#### `opponentMoved`

**Description**: Opponent made a move
**Direction**: Server → Client (opponent)

**Emits**:
```typescript
interface OpponentMovedEvent {
  playerId: string;
  move: Move;
  gameState: GameState;
  timestamp: Date;
}
```

---

#### `gameStateUpdate`

**Description**: Game state updated (skill effects, timers, etc.)
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface GameStateUpdateEvent {
  gameState: GameState;
  changes: {
    type: 'skill_effect' | 'timer_update' | 'check_status';
    data: unknown;
  };
}
```

---

#### `check`

**Description**: Player's king is in check
**Direction**: Server → Client (affected player)

**Emits**:
```typescript
interface CheckEvent {
  playerColor: 'red' | 'black';
  gameState: GameState;
}
```

---

#### `checkmate`

**Description**: Game ended by checkmate
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface CheckmateEvent {
  winner: 'red' | 'black';
  loser: 'red' | 'black';
  gameState: GameState;
  reason: 'checkmate';
}
```

---

## Skill Events

### Server → Client

#### `skillActivated`

**Description**: Player activated a skill
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface SkillActivatedEvent {
  playerId: string;
  playerColor: 'red' | 'black';
  skillId: string;
  skillName: string;
  target?: Position | Piece;
  effect: ActiveEffect;
  gameState: GameState;
}
```

---

#### `skillEffect`

**Description**: Skill effect applied (visual feedback)
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface SkillEffectEvent {
  effectId: string;
  skillId: string;
  type: 'damage' | 'buff' | 'debuff' | 'special';
  duration?: number;  // Turns or seconds
  targets: (Position | Piece)[];
  visual: {
    icon: string;
    color: string;
    animation: string;
  };
}
```

---

## Player Request Events

### Client → Server

#### `requestDraw`

**Description**: Request a draw
**Direction**: Client → Server

**Emits**:
```typescript
interface RequestDrawRequest {
  roomId: string;
  sessionId: string;
}
```

**Server Response** → Broadcasts to opponent → `drawRequested`

---

#### `requestUndo`

**Description**: Request to undo last move
**Direction**: Client → Server

**Emits**:
```typescript
interface RequestUndoRequest {
  roomId: string;
  sessionId: string;
  moveId: string;  // ID of move to undo
}
```

**Server Response** → Broadcasts to opponent → `undoRequested`

---

#### `resign`

**Description**: Resign from the game
**Direction**: Client → Server

**Emits**:
```typescript
interface ResignRequest {
  roomId: string;
  sessionId: string;
}
```

**Server Response** → `gameOver` (all players)

---

#### `respondToRequest`

**Description**: Respond to draw/undo request
**Direction**: Client → Server

**Emits**:
```typescript
interface RespondToRequestRequest {
  roomId: string;
  sessionId: string;
  requestId: string;
  response: 'accept' | 'decline';
  requestType: 'draw' | 'undo';
}
```

**Server Response** → `requestResponse` (all players)

---

### Server → Client

#### `drawRequested`

**Description**: Opponent requested a draw
**Direction**: Server → Client (opponent)

**Emits**:
```typescript
interface DrawRequestedEvent {
  playerId: string;
  playerName: string;
  requestId: string;
  roomId: string;
  timeout: number;  // Seconds to respond (default: 30)
}
```

---

#### `undoRequested`

**Description**: Opponent requested an undo
**Direction**: Server → Client (opponent)

**Emits**:
```typescript
interface UndoRequestedEvent {
  playerId: string;
  playerName: string;
  requestId: string;
  moveId: string;
  move: Move;  // The move to undo
  roomId: string;
  timeout: number;
}
```

---

#### `requestResponse`

**Description**: Player responded to request
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface RequestResponseEvent {
  requestId: string;
  requestType: 'draw' | 'undo';
  response: 'accept' | 'decline';
  respondedBy: string;
  roomId: string;
}
```

---

#### `gameOver`

**Description**: Game ended
**Direction**: Server → Client (all players)

**Emits**:
```typescript
interface GameOverEvent {
  winner: 'red' | 'black' | 'draw';
  loser: 'red' | 'black' | null;
  reason: 'checkmate' | 'resignation' | 'timeout' | 'agreement' | 'stalemate';
  gameState: GameState;
  matchRecord: MatchRecord;
}
```

---

## Connection Status Events

### Server → Client

#### `playerConnected`

**Description**: Player reconnected after disconnect
**Direction**: Server → Client (other players)

**Emits**:
```typescript
interface PlayerConnectedEvent {
  playerId: string;
  playerName: string;
  roomId: string;
  timestamp: Date;
}
```

---

#### `playerDisconnected`

**Description**: Player disconnected (temporarily)
**Direction**: Server → Client (other players)

**Emits**:
```typescript
interface PlayerDisconnectedEvent {
  playerId: string;
  playerName: string;
  roomId: string;
  reason: 'network' | 'timeout' | 'manual';
  timestamp: Date;
}
```

---

#### `opponentAbandoned`

**Description**: Opponent left game permanently
**Direction**: Server → Client (waiting player)

**Emits**:
```typescript
interface OpponentAbandonedEvent {
  message: string;
  reason: 'PLAYER_LEFT' | 'TIMEOUT';
  roomId: string;
}
```

---

## Error Events

### Server → Client

#### `error`

**Description**: Generic error response
**Direction**: Server → Client

**Emits**:
```typescript
interface ErrorResponse {
  success: false;
  error: string;
  code: ErrorCode;
  details?: unknown;
}

type ErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'NOT_IN_ROOM'
  | 'INVALID_SESSION'
  | 'GAME_ALREADY_STARTED'
  | 'NOT_YOUR_TURN'
  | 'ILLEGAL_MOVE'
  | 'HERO_ALREADY_SELECTED'
  | 'SKILL_ON_COOLDOWN'
  | 'INVALID_REQUEST'
  | 'SERVER_ERROR';
}
```

---

## Event Sequence Diagrams

### Complete Game Flow

```
Client A (Red)          Server            Client B (Black)
     |                    |                     |
     | createRoom         |                     |
     |------------------->|                     |
     |                    |                     |
     | roomCreated        |                     |
     |<-------------------|                     |
     |                    |                     |
     |                    |  joinRoom           |
     |                    |<--------------------|
     |                    |                     |
     |                    |  roomJoined          |
     |                    |-------------------->|
     |                    |                     |
     | playerJoined       |                     |
     |<-------------------|---------------------|
     |                    |                     |
     | selectHero         |  selectHero         |
     |------------------->|<--------------------|
     |                    |                     |
     | heroSelected       |  heroSelected       |
     |<-------------------|---------------------|
     |                    |                     |
     | gameStarted        |  gameStarted        |
     |<-------------------|---------------------|
     |                    |                     |
     | makeMove           |                     |
     |------------------->|                     |
     |                    |                     |
     | moveAccepted       |  opponentMoved      |
     |<-------------------|---------------------|
     |                    |                     |
     | activateSkill      |                     |
     |------------------->|                     |
     |                    |                     |
     | skillActivated     |  skillActivated     |
     |<-------------------|---------------------|
     |                    |                     |
     | ... (more moves)   |                     |
     |                    |                     |
     | checkmate          |  checkmate          |
     |<-------------------|---------------------|
     |                    |                     |
     | gameOver           |  gameOver           |
     |<-------------------|---------------------|
```

---

## Implementation Notes

### Client-Side (Web & Android)

```typescript
// packages/multiplayer/src/socketClient.ts
import { io, Socket } from 'socket.io-client';

export function createSocket(serverUrl: string): Socket {
  return io(serverUrl, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    timeout: 10000,
  });
}

export function setupGameSocket(socket: Socket): void {
  // Room events
  socket.on('roomCreated', (data) => handleRoomCreated(data));
  socket.on('roomJoined', (data) => handleRoomJoined(data));
  socket.on('playerJoined', (data) => handlePlayerJoined(data));

  // Gameplay events
  socket.on('gameStarted', (data) => handleGameStarted(data));
  socket.on('moveAccepted', (data) => handleMoveAccepted(data));
  socket.on('opponentMoved', (data) => handleOpponentMoved(data));
  socket.on('moveRejected', (data) => handleMoveRejected(data));

  // Skill events
  socket.on('skillActivated', (data) => handleSkillActivated(data));

  // Game status events
  socket.on('check', (data) => handleCheck(data));
  socket.on('checkmate', (data) => handleCheckmate(data));
  socket.on('gameOver', (data) => handleGameOver(data));

  // Connection events
  socket.on('playerDisconnected', (data) => handlePlayerDisconnected(data));
  socket.on('error', (data) => handleError(data));
}
```

### Server-Side (No Changes Required)

The existing Socket.IO server already implements these events. No server-side changes are required for Android compatibility.

---

## Versioning

**Current Protocol Version**: `1.0.0`

**Version Negotiation**:
```typescript
// Client sends version on connection
socket.emit('handshake', {
  protocolVersion: '1.0.0',
  clientVersion: '1.0.0',  // App version
  platform: 'android' | 'web',
});

// Server responds with compatibility
socket.on('handshake', (response) => {
  if (!response.compatible) {
    showUpdateRequired(response.minimumVersion);
  }
});
```

---

## Testing

### Contract Testing

```typescript
// packages/multiplayer/src/__tests__/socket-events.test.ts
import { expect } from 'vitest';

describe('Socket Events Contract', () => {
  it('should validate createRoom request schema', () => {
    const request: CreateRoomRequest = {
      sessionId: 'uuid',
      displayName: 'Player1',
    };

    expect(request.sessionId).toBeDefined();
    expect(request.displayName).length.toBeGreaterThan(0);
    expect(request.displayName.length).toBeLessThanOrEqual(20);
  });

  it('should validate moveAccepted response schema', () => {
    const response: MoveAcceptedResponse = {
      success: true,
      move: { /* valid move */ },
      gameState: { /* valid game state */ },
    };

    expect(response.success).toBe(true);
    expect(response.move).toBeDefined();
    expect(response.gameState).toBeDefined();
  });
});
```

---

## Next Steps

1. ✅ Socket events contract defined
2. 📋 Implement types in `packages/multiplayer/src/types.ts`
3. 📋 Create event handlers in `packages/multiplayer/src/socketClient.ts`
4. 📋 Add contract tests
5. ⏳ Implement in Android app

---

**Document Version**: 1.0
**Last Updated**: 2026-01-12
**Status**: ✅ Complete
