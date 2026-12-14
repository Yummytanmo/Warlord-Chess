import { randomUUID } from 'node:crypto';
import { GameManager } from '../src/lib/gameManager.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import type { RoomView } from '../src/types/multiplayer.js';

interface Seat {
  sessionId: string;
  socketId: string;
  joinedAt: number;
  displayName: string;
  color: PlayerColor;
  isConnected: boolean;
}

export class Room {
  readonly id = randomUUID();
  readonly createdAt = Date.now();
  lastActivityAt = this.createdAt;
  readonly players: Seat[] = [];
  readonly game = new GameManager();
  gameState = this.game.createNewGame();
  pending?: RoomView['pending'];

  get status(): RoomView['status'] {
    if (this.gameState.gamePhase === GamePhase.GAME_OVER) return 'ended';
    return this.players.length === 2 ? 'active' : 'waiting';
  }

  // Session IDs authorize reconnections and must stay on the server.
  view(): RoomView {
    const player = this.game.getCurrentPlayer(this.gameState);
    return {
      id: this.id,
      status: this.status,
      players: this.players.map(({ color, displayName, isConnected }) => ({ color, displayName, isConnected })),
      gameState: this.gameState,
      availableSkillIds: this.game.getAvailableSkills(this.gameState, player.id).map(skill => skill.id),
      pending: this.pending,
    };
  }

  disconnect(socketId: string) {
    const player = this.players.find(p => p.socketId === socketId);
    if (!player) return;
    player.isConnected = false;
    this.pending = undefined;
    this.lastActivityAt = Date.now();
    return player;
  }
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();

  createRoom(sessionId: string, displayName?: string, socketId = '') {
    const room = new Room();
    room.players.push({
      sessionId, socketId, joinedAt: Date.now(), color: PlayerColor.RED,
      displayName: displayName || 'Player 1', isConnected: true,
    });
    this.rooms.set(room.id, room);
    return room;
  }

  getRoom(id: string) {
    return this.rooms.get(id);
  }

  joinRoom(id: string, sessionId: string, socketId: string, displayName?: string) {
    const room = this.rooms.get(id);
    if (!room) return { success: false, error: 'room_not_found' } as const;
    let player = room.players.find(p => p.sessionId === sessionId);
    const previousSocketId = player?.socketId;
    if (player) {
      player.socketId = socketId;
      player.isConnected = true;
    } else {
      if (room.status === 'ended') return { success: false, error: 'room_ended' } as const;
      if (room.players.length >= 2) return { success: false, error: 'room_full' } as const;
      player = {
        sessionId, socketId, joinedAt: Date.now(), color: PlayerColor.BLACK,
        displayName: displayName || 'Player 2', isConnected: true,
      };
      room.players.push(player);
    }
    room.lastActivityAt = Date.now();
    return { success: true, room, player, previousSocketId } as const;
  }

  removeInactive(now = Date.now()) {
    for (const [id, room] of this.rooms) {
      if (!room.players.some(p => p.isConnected) && now - room.lastActivityAt >= 30 * 60_000) {
        this.rooms.delete(id);
      }
    }
  }
}
