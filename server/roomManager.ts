import { createHash, randomInt, randomUUID } from 'node:crypto';
import { GameManager } from '../src/lib/gameManager.js';
import { clockAt, initialClock, type RunningClock } from '../src/lib/multiplayer/clock.js';
import { restoreGame } from '../src/lib/multiplayer/snapshot.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import { matchLifetime, type BoardAction, type GameSnapshot, type Identity, type RoomSettings, type RoomView } from '../src/types/multiplayer.js';

type Seat = RoomView['players'][number] & {
  sessionHash: string;
  lastSeen: number;
  previewId?: string;
  leftRevision?: number;
  recall?: { digest: string; expiresAt: number };
};
export interface RoomData {
  allowSpectators?: boolean;
  lobby?: boolean;
  creatorHash?: string;
  clock?: RunningClock;
  id: string;
  code: string;
  topic: string;
  revision: number;
  players: Seat[];
  pending?: RoomView['pending'];
  reply?: RoomView['reply'];
  gameState: GameSnapshot;
  turns: BoardAction[];
}

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');

// Share the same replay identity with both seats and spectators. Only board
// actions enter turns, so no seat credentials, chat or room commands travel with it.
export function roundRecord(data: RoomData, roundId = data.gameState.roundId ?? 1) {
  return { roundKey: hash('capture:' + data.id + ':' + roundId).slice(0, 24), actions: data.turns };
}

export const lifetime = 30 * 60_000;
export function expiry(data: RoomData) {
  return Date.now() + (data.gameState.gamePhase === GamePhase.PLAYING ? matchLifetime : lifetime);
}

function seat({ sessionId, displayName }: Identity, color: PlayerColor, now: number, seatNumber: 1 | 2): Seat {
  return {
    sessionHash: hash(sessionId), color, lastSeen: now, isConnected: true,
    displayName: displayName || 'Player ' + seatNumber,
  };
}

export class Room {
  readonly game: GameManager;
  gameState;

  constructor(readonly data: RoomData) {
    this.game = new GameManager(data.gameState.roundId ?? 1);
    this.gameState = restoreGame(data.gameState);
  }

  static create(host: Identity & Partial<RoomSettings> & { lobby?: boolean }, now: number) {
    return new Room({
      id: randomUUID(), code: String(randomInt(100000, 1000000)), topic: randomUUID(),
      allowSpectators: host.allowSpectators === true,
      lobby: host.lobby, creatorHash: host.lobby ? hash(host.sessionId) : undefined,
      revision: 1, players: host.lobby && host.allowSpectators && host.watchFirst
        ? [] : [seat(host, host.color ?? PlayerColor.RED, now, 1)],
      clock: initialClock(host.timeControl),
      // The existing pre-game phase covers selecting a hero or confirming a classic seat.
      gameState: { ...new GameManager().createNewGame(host.mode), gamePhase: GamePhase.HERO_SELECTION }, turns: [],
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
    const color = this.players[0]?.color === PlayerColor.RED ? PlayerColor.BLACK : PlayerColor.RED;
    const player = seat(guest, color, now, 2);
    this.players.push(player);
    return { success: true, player } as const;
  }

  // A vacant seat is claimed against the revision the visitor actually saw.
  changeSeat(guest: Identity, color: PlayerColor | null, now: number) {
    const mine = this.players.find(p => p.sessionHash === hash(guest.sessionId));
    if (this.gameState.gamePhase === GamePhase.PLAYING) return '对局中不能更换席位';
    if (color === null) {
      if (!mine) return '只有棋手能让座';
      this.data.players = this.players.filter(p => p !== mine && p.isConnected && now - p.lastSeen < 45_000);
      this.data.lobby = true;
      this.data.turns = [];
      this.gameState = { ...this.game.createNewGame(this.gameState.mode), gamePhase: GamePhase.HERO_SELECTION };
      this.data.clock = initialClock(this.data.clock?.control);
      for (const player of this.players) {
        delete player.previewId;
        delete player.ready;
      }
    } else {
      if (!this.data.lobby) return '席位已满，请等待棋手让座';
      const occupant = this.players.find(p => p.color === color);
      if (occupant && occupant !== mine) return '该席位已有人，请重新选择';
      if (mine) {
        mine.color = color;
        mine.isConnected = true;
        mine.lastSeen = now;
      } else {
        this.players.push(seat(guest, color, now, this.players.length ? 2 : 1));
      }
      if (this.players.length === 2) this.data.lobby = false;
    }
    this.data.pending = undefined;
    this.data.reply = undefined;
    return undefined;
  }

  swapSides() {
    const [host, guest] = this.players;
    [host.color, guest.color] = [guest.color, host.color];
    // The board slots stay red and black. A confirmed hero belongs to the person.
    const [red, black] = this.gameState.players;
    [red.hero, black.hero] = [black.hero, red.hero];
  }

  // The normal path restores one snapshot. Only undo needs to replay the current round.
  undo() {
    const { roundId = 1, players, moveHistory } = this.gameState;
    const game = new GameManager(roundId - 1);
    let state = game.restartGame(players, this.gameState.mode);
    state.heroRulesVersion = this.gameState.heroRulesVersion;
    state.wenbieCost = this.gameState.wenbieCost;
    if (state.heroRulesVersion === 1) {
      state.players.forEach((player, i) => {
        for (const skill of player.hero.skills) {
          const saved = players[i].hero.skills.find(s => s.id === skill.id);
          if (saved) skill.description = saved.description;
        }
      });
    }
    this.data.turns.pop();
    for (const action of this.data.turns) {
      const result = game.playAction(state, action);
      if (!result.success) throw new Error('Cannot replay saved turn');
      state = result.state;
    }
    state.moveHistory = moveHistory.slice(0, state.moveHistory.length);
    this.gameState = state;
  }

  // Keep seat credentials and the broadcast topic outside the public view.
  view(): RoomView {
    const player = this.game.getCurrentPlayer(this.gameState);
    return {
      id: this.data.id, revision: this.data.revision, status: this.status, lobby: this.data.lobby,
      ...roundRecord(this.data, this.gameState.roundId),
      clock: this.data.clock && clockAt(this.data.clock, this.gameState.currentPlayer, Date.now()),
      allowSpectators: this.data.allowSpectators,
      code: this.status === 'waiting' ? this.data.code : undefined,
      players: this.players.map(({ color, displayName, isConnected, pieceSkin, ready }) => ({ color, displayName, isConnected, pieceSkin, ready })),
      gameState: this.gameState,
      availableSkillIds: this.game.getAvailableSkills(this.gameState, player.id).map(skill => skill.id),
      pending: this.pending, reply: this.data.reply,
    };
  }
}
