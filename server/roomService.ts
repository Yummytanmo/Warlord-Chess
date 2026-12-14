import type { RoomCommand } from '../src/lib/multiplayer/protocol.js';
import type { RealtimeConfig, RoomResult } from '../src/types/multiplayer.js';
import { applyAction } from './actions.js';
import { hash, Room, type RoomData } from './roomManager.js';
import type { RoomStore } from './roomStore.js';

const heartbeatMs = 12_000;
const stale = (seat: RoomData['players'][number], now: number) => seat.isConnected && now - seat.lastSeen >= 45_000;
const fail = (error: string) => ({ success: false, error } as const);

export function roomService(store: RoomStore, realtime?: Omit<RealtimeConfig, 'topic'>) {
  return async function execute(command: RoomCommand): Promise<RoomResult> {
    const session = hash(command.sessionId);
    if (command.op === 'sync' && command.revision && store.seatsAt) {
      const players = await store.seatsAt(command.roomId, command.revision);
      const player = players?.find(p => p.sessionHash === session);
      const now = Date.now();
      if (player?.isConnected && now - player.lastSeen < heartbeatMs && !players?.some(p => stale(p, now))) {
        return { success: true, yourColor: player.color };
      }
    }
    for (let i = 0; i < 5; i++) {
      const now = Date.now();
      if (command.op === 'create') {
        const key = hash(session + command.requestId);
        const data = await store.create(key, Room.create(command, now).data);
        if (!data) continue; // Six-digit code collision.
        return { success: true, yourColor: data.players[0].color, room: new Room(data).view() };
      }

      if (command.op !== 'join' && command.roomId.length === 6) return fail('room_not_found');
      const saved = await store.load(command.roomId);
      if (!saved) return fail('room_not_found');
      const { data } = saved;
      const room = new Room(data);
      let player = data.players.find(p => p.sessionHash === session);
      let changed = false;
      if (!player) {
        if (command.roomId.length === 6 && data.players.length > 1) return fail('room_not_found');
        if (command.op !== 'join') return fail('未加入房间');
        const joined = room.join(command, now);
        if (!joined.success) return joined;
        player = joined.player;
        changed = true;
      }

      for (const seat of data.players) {
        if (stale(seat, now)) {
          seat.isConnected = false;
          room.pending = undefined;
          changed = true;
        }
      }
      if (!player.isConnected) {
        player.isConnected = true;
        changed = true;
      }
      const heartbeat = now - player.lastSeen >= heartbeatMs;
      player.lastSeen = now;

      if (command.op === 'act') {
        const { action, revision } = command;
        // Both players may independently choose a hero on the same revision.
        if (revision !== data.revision && !(action.type === 'select' && revision === data.revision - 1 &&
          data.players.length === 2 && room.gameState.players.some(p => p.hero.id))) {
          return fail('棋局已更新，请确认后再操作');
        }
        if (changed && (action.type === 'request' || action.type === 'respond')) {
          return fail('连接状态已变化，请重新发起请求');
        }
        const result = applyAction(room, player.color, action);
        if (!result.success) return result;
        if (action.type === 'respond') data.reply = {
          kind: action.kind, accepted: action.accept, from: player.color, revision: data.revision + 1,
        };
        data.gameState = room.gameState;
        changed = true;
      }

      if (changed) data.revision++;
      // A competing function may have won the seat or turn. Re-read and revalidate.
      if ((changed || heartbeat) && !await store.save(saved, changed && !!realtime)) continue;
      const unchanged = command.op === 'sync' && command.revision === data.revision;
      return {
        success: true, yourColor: player.color, room: unchanged ? undefined : room.view(),
        realtime: command.op === 'join' && realtime ? { ...realtime, topic: data.topic } : undefined,
      };
    }
    return fail('房间繁忙，请重试');
  };
}
