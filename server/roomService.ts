import { randomBytes } from 'node:crypto';
import { advanceClock, clockAt, timeout } from '../src/lib/multiplayer/clock.js';
import type { RoomCommand } from '../src/lib/multiplayer/protocol.js';
import { getHeroById } from '../src/lib/heroes.js';
import type { PieceSkin } from '../src/lib/player.js';
import { GamePhase } from '../src/types/game.js';
import { recallMinutes, type RealtimeConfig, type RoomResult } from '../src/types/multiplayer.js';
import { applyAction } from './actions.js';
import { sendChat, syncChat } from './roomChat.js';
import { hash, roundRecord, Room, type RoomData } from './roomManager.js';
import type { RoomStore } from './roomStore.js';

const heartbeatMs = 12_000;
const stale = (seat: RoomData['players'][number], now: number) => seat.isConnected && now - seat.lastSeen >= 45_000;
const fail = (error: string) => ({ success: false, error } as const);

function previews(seats: RoomData['players']) {
  const picked = seats.filter(p => p.previewId);
  return picked.length ? Object.fromEntries(picked.map(p => [p.color, p.previewId])) : undefined;
}

export function roomService(store: RoomStore, realtime?: Omit<RealtimeConfig, 'topic'>,
  equippedSkin?: (key: string) => Promise<PieceSkin | undefined>) {
  return async function execute(command: RoomCommand): Promise<RoomResult> {
    if (command.op === 'chat') return sendChat(store, command, !!realtime);
    if (command.op === 'spectate') {
      const { roomId, revision } = command;
      const unchanged = { success: true, yourColor: null } as const;
      // Spectator revisions also cover the two stale seats and an elapsed clock,
      // without needing any writes when both players have disconnected.
      if (revision && store.seatsAt) {
        const current = Math.floor(revision / 4);
        const info = await store.seatsAt(roomId, current, true);
        if (info && revision % 4 === info.players.filter(p => stale(p, Date.now())).length) {
          const chat = await syncChat(store, { id: roomId, topic: info.topic, revision: current },
            info.social, command.chatVersion, command.watcher, !!realtime);
          return { ...unchanged, chat, previews: previews(info.players) };
        }
      }
      const saved = await store.load(roomId);
      if (!saved?.data.allowSpectators || (!saved.data.lobby && saved.data.players.length !== 2)) return fail('watch_unavailable');
      const { data } = saved;
      const chat = await syncChat(store, data, saved.social, command.chatVersion, command.watcher, !!realtime);
      const now = Date.now();
      const expired = data.clock?.deadline !== undefined && data.clock.deadline <= now;
      const version = data.revision * 4 + data.players.filter(p => stale(p, now)).length + Number(expired);
      if (revision === version || command.watcher?.leaving) return { ...unchanged, chat, previews: previews(data.players) };

      const gameState = { ...data.gameState };
      const clock = data.clock && clockAt(data.clock, gameState.currentPlayer, now);
      if (expired) timeout(gameState);
      const choosing = gameState.gamePhase === GamePhase.HERO_SELECTION;
      const players = data.players.map(p => ({
        color: p.color, displayName: p.displayName, pieceSkin: p.pieceSkin, isConnected: p.isConnected && !stale(p, now),
        ready: choosing && (gameState.mode === 'classic' ? !!p.ready : !!gameState.players.find(seat => seat.color === p.color)?.hero.id),
      }));
      return {
        ...unchanged, chat, previews: choosing ? previews(data.players) : undefined,
        room: { id: roomId, revision: version, code: data.lobby ? data.code : undefined, clock, players, gameState, availableSkillIds: [], lobby: data.lobby,
          ...roundRecord(data),
          status: data.lobby ? 'waiting' : gameState.gamePhase === GamePhase.GAME_OVER ? 'ended' : 'active' },
        realtime: !revision && realtime ? { ...realtime, topic: data.topic } : undefined,
      };
    }
    const session = hash(command.sessionId);
    if (command.op === 'sync' && command.revision && store.seatsAt) {
      const info = await store.seatsAt(command.roomId, command.revision);
      const player = info?.players.find(p => p.sessionHash === session);
      const now = Date.now();
      if (info && player?.isConnected && now - player.lastSeen < heartbeatMs && !info.players.some(p => stale(p, now))) {
        const chat = await syncChat(store,
          { id: command.roomId, revision: command.revision, topic: info.topic },
          info.social, command.chatVersion, command, !!realtime);
        return { success: true, yourColor: player.color, chat };
      }
    }
    // Only the verified cosmetic travels with the seat, including after swaps and recalls.
    let skin: Promise<PieceSkin | undefined> | undefined;
    function seatSkin(key?: string) {
      if (!key || !equippedSkin) return;
      // A profile outage should not prevent either player from taking a seat.
      return skin ??= equippedSkin(key).catch(() => undefined);
    }
    for (let i = 0; i < 5; i++) {
      const now = Date.now();
      if (command.op === 'create') {
        const key = hash(session + command.requestId);
        const hostSkin = await seatSkin(command.playerKey);
        const room = Room.create(command, Date.now());
        if (room.players[0]) room.players[0].pieceSkin = hostSkin;
        const data = await store.create(key, room.data);
        if (!data) continue; // Six-digit code collision.
        const host = data.players.find(p => p.sessionHash === session);
        if (!host && (!data.lobby || data.creatorHash !== session)) return fail('seat_lost');
        return { success: true, yourColor: host?.color ?? null, room: new Room(data).view() };
      }

      if (command.op !== 'join' && command.roomId.length === 6) return fail('room_not_found');
      const saved = await store.load(command.roomId);
      if (!saved) return fail('room_not_found');
      const { data } = saved;
      let player = data.players.find(p => p.sessionHash === session);
      if (command.op === 'preview') {
        if (!player?.isConnected || !data.allowSpectators || data.lobby || data.players.length !== 2 || data.gameState.mode === 'classic' ||
            data.gameState.gamePhase !== GamePhase.HERO_SELECTION || data.gameState.roundId !== command.roundId ||
            !getHeroById(command.heroId) || data.gameState.players.some(p => p.color === player!.color && p.hero.id)) {
          return fail('选将预览已失效');
        }
        // Preview changes do not invalidate either player's confirmation or seat request.
        if (player.previewId !== command.heroId) {
          player.previewId = command.heroId;
          if (!await store.save(saved, !!realtime)) continue;
        }
        return { success: true, yourColor: player.color };
      }
      if (command.op === 'seat') {
        if (command.revision !== data.revision) return fail('席位已变化，请重新选择');
        const room = new Room(data);
        const error = room.changeSeat(command, command.color, now);
        if (error) return fail(error);
        if (command.color && !player) {
          const joined = data.players.find(p => p.sessionHash === session)!;
          joined.pieceSkin = await seatSkin(command.playerKey);
        }
        data.gameState = room.gameState;
        data.revision++;
        if (!await store.save(saved, !!realtime)) continue;
        return { success: true, yourColor: command.color, room: room.view() };
      }
      // Settle an elapsed turn before processing a late move, request, or reconnection.
      if (data.clock?.deadline !== undefined && data.clock.deadline <= now && (player || command.op === 'resume')) {
        data.clock = clockAt(data.clock, data.gameState.currentPlayer, now);
        timeout(data.gameState);
        data.pending = undefined;
        data.revision++;
        if (!await store.save(saved, !!realtime)) continue;
        if (command.op === 'act') return fail('已超时，对局结束');
        // Read the new generation before updating presence or revalidating a seat.
        continue;
      }
      // The home screen must not reconnect a seat or extend the life of a match.
      if (command.op === 'info') {
        if (!player) return fail('seat_lost');
        if (data.gameState.gamePhase !== GamePhase.PLAYING) return fail('room_ended');
        const yourColor = player.color;
        const hero = data.gameState.mode === 'classic' ? '经典象棋' : data.gameState.players.find(p => p.color === yourColor)!.hero.name;
        return { success: true, yourColor, summary: { hero, moves: data.gameState.moveHistory.length } };
      }
      if (command.op === 'leave') {
        if (!player) return fail('seat_lost');
        if (player.isConnected && command.revision === data.revision) {
          if (data.lobby || data.gameState.gamePhase === GamePhase.GAME_OVER) {
            const room = new Room(data);
            room.changeSeat(command, null, now);
            data.gameState = room.gameState;
          } else {
            player.isConnected = false;
            player.leftRevision = data.revision + 1;
          }
          data.pending = undefined;
          data.revision++;
          if (!await store.save(saved, !!realtime)) continue;
        }
        return { success: true, yourColor: player.color };
      }

      const room = new Room(data);
      let changed = false;
      if (command.op === 'resume') {
        const digest = hash(command.token);
        const target = data.players.find(p => p.recall?.digest === digest);
        if (room.status !== 'active' || !target?.recall || target.isConnected || target.recall.expiresAt <= now) {
          return fail('invalid_recall');
        }
        if (player && player !== target) return fail('不能使用对手的续局链接替自己换边');
        // The same compare-and-swap that consumes the invitation replaces the old credential.
        target.sessionHash = session;
        player = target;
      }
      if (!player) {
        if (command.op === 'join' && data.lobby) {
          return { success: true, yourColor: null, room: command.revision === data.revision ? undefined : room.view(),
            realtime: !command.revision && realtime ? { ...realtime, topic: data.topic } : undefined };
        }
        if (command.roomId.length === 6 && data.players.length > 1) return fail('room_not_found');
        if (command.op !== 'join') return fail('seat_lost');
        const joined = room.join(command, now);
        if (!joined.success) return data.allowSpectators ? { ...joined, canSpectate: true } : joined;
        player = joined.player;
        player.pieceSkin = await seatSkin(command.playerKey);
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
        // A poll already in flight when the player left must not reclaim the seat.
        if (command.op === 'sync' && command.revision && player.leftRevision && command.revision < player.leftRevision) {
          return { success: true, yourColor: player.color, room: room.view() };
        }
        delete player.leftRevision;
        delete player.recall;
        player.isConnected = true;
        data.pending = undefined;
        changed = true;
      }
      const heartbeat = now - player.lastSeen >= heartbeatMs;
      player.lastSeen = now;

      if (command.op === 'recall') {
        const other = data.players.find(p => p !== player);
        if (!other || room.status !== 'active' || other.isConnected) return fail('只能邀请已离线的对手');
        const token = randomBytes(32).toString('base64url');
        const expiresAt = now + recallMinutes * 60_000;
        other.recall = { digest: hash(token), expiresAt };
        if (changed) data.revision++;
        if (!await store.save(saved, changed && !!realtime)) continue;
        return { success: true, yourColor: player.color, recall: { token, expiresAt } };
      }

      if (command.op === 'act') {
        const { action, revision } = command;
        // Allow concurrent confirmations, but never carry one across a side swap.
        const paired = (action.type === 'select' && room.gameState.players.some(p => p.hero.id)) ||
          (action.type === 'ready' && data.players.some(p => p.ready && p !== player));
        if (revision !== data.revision && !(paired && revision === data.revision - 1 &&
          data.reply?.revision !== data.revision && data.players.length === 2)) {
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
        if (data.clock) data.clock = advanceClock(data.clock, data.gameState, room.gameState, action, now);
        data.gameState = room.gameState;
        if (data.gameState.gamePhase !== GamePhase.HERO_SELECTION ||
            (action.type === 'respond' && action.kind === 'reselect' && action.accept)) {
          for (const seat of data.players) delete seat.previewId;
        }
        changed = true;
      }

      if (changed) data.revision++;
      // A competing function may have won the seat or turn. Re-read and revalidate.
      if ((changed || heartbeat) && !await store.save(saved, changed && !!realtime)) continue;
      const unchanged = command.op === 'sync' && command.revision === data.revision;
      const chat = command.op === 'sync' || command.op === 'join'
        ? await syncChat(store, data, saved.social, command.chatVersion, command, !!realtime) : undefined;
      return {
        success: true, yourColor: player.color, room: unchanged ? undefined : room.view(), chat,
        realtime: command.op === 'join' && realtime ? { ...realtime, topic: data.topic } : undefined,
      };
    }
    return fail('房间繁忙，请重试');
  };
}
