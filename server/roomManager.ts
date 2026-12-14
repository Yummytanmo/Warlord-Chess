import { createHash, randomInt, randomUUID } from 'node:crypto';
import { GameManager } from '../src/lib/gameManager.js';
import { restoreGame } from '../src/lib/multiplayer/snapshot.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import type { GameAction, GameSnapshot, Identity, RoomView } from '../src/types/multiplayer.js';

type Turn = Extract<GameAction, { type: 'move' | 'skill' | 'skip' }>;
type Seat = RoomView['players'][number] & { sessionHash: string; lastSeen: number };
export interface RoomData {
  id: string;
  code: string;
  topic: string;
  revision: number;
  players: Seat[];
  pending?: RoomView['pending'];
  reply?: RoomView['reply'];
  gameState: GameSnapshot;
  turns: Turn[];
}

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const lifetime = 30 * 60_000;

function seat({ sessionId, displayName }: Identity, color: PlayerColor, now: number): Seat {
  return {
    sessionHash: hash(sessionId), color, lastSeen: now, isConnected: true,
    displayName: displayName || (color === PlayerColor.RED ? 'Player 1' : 'Player 2'),
  };
}

export class Room {
  readonly game: GameManager;
  gameState;

  constructor(readonly data: RoomData) {
    this.game = new GameManager(data.gameState.roundId);
    this.gameState = restoreGame(data.gameState);
  }

  static create(host: Identity, now: number) {
    return new Room({
      id: randomUUID(), code: String(randomInt(100000, 1000000)), topic: randomUUID(),
      revision: 1, players: [seat(host, PlayerColor.RED, now)],
      gameState: new GameManager().createNewGame(), turns: [],
    });
  }

  get players() { return this.data.players; }
  get pending() { return this.data.pending; }
  set pending(value) { this.data.pending = value; }

  get status(): RoomView['status'] {
    if (this.gameState.gamePhase === GamePhase.GAME_OVER) return 'ended';
    return this.players.length === 2 ? 'active' : 'waiting';
  }

  join(guest: Identity, now: number) {
    if (this.status === 'ended') return { success: false, error: 'room_ended' } as const;
    if (this.players.length >= 2) return { success: false, error: 'room_full' } as const;
    const player = seat(guest, PlayerColor.BLACK, now);
    this.players.push(player);
    return { success: true, player } as const;
  }

  // The normal path restores one snapshot. Only undo needs to replay the current round.
  undo() {
    const { roundId = 1, players, moveHistory } = this.gameState;
    const game = new GameManager(roundId - 1);
    let state = game.restartGame(players);
    this.data.turns.pop();
    for (const action of this.data.turns) {
      const result = game.playAction(state, action);
      if (!result.success) throw new Error('Cannot replay saved turn');
      state = result.state;
    }
    state.moveHistory = moveHistory.slice(0, state.moveHistory.length);
    this.gameState = state;
  }

  // Never expose seat credentials, the command log, or the broadcast topic in the board.
  view(): RoomView {
    const player = this.game.getCurrentPlayer(this.gameState);
    return {
      id: this.data.id, revision: this.data.revision, status: this.status,
      code: this.status === 'waiting' ? this.data.code : undefined,
      players: this.players.map(({ color, displayName, isConnected }) => ({ color, displayName, isConnected })),
      gameState: this.gameState,
      availableSkillIds: this.game.getAvailableSkills(this.gameState, player.id).map(skill => skill.id),
      pending: this.pending, reply: this.data.reply,
    };
  }
}
