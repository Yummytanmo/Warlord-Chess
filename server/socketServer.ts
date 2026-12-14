import type { Server as HttpServer } from 'node:http';
import type { Http2SecureServer } from 'node:http2';
import { Server } from 'socket.io';
import { SOCKET_PATH, type ClientEvents, type Identity, type ServerEvents } from '../src/types/multiplayer.js';
import { RoomManager, type Room } from './roomManager.js';
import { applyAction } from './actions.js';

function validIdentity(player: Identity) {
  return typeof player?.sessionId === 'string' && player.sessionId.length > 0 &&
    player.sessionId.length <= 128 &&
    (player.displayName === undefined || (typeof player.displayName === 'string' && player.displayName.length <= 64));
}

export function attachGameServer(server: HttpServer | Http2SecureServer, { websocketOnly = false } = {}) {
  const io = new Server<ClientEvents, ServerEvents>(server, {
    path: SOCKET_PATH,
    ...(websocketOnly && { addTrailingSlash: false, transports: ['websocket'] as const }),
    serveClient: false,
    destroyUpgrade: false, // Vite also handles WebSocket upgrades in development.
  });
  const rooms = new RoomManager();
  const cleanup = setInterval(() => rooms.removeInactive(), 60_000);
  cleanup.unref();
  server.once('close', () => clearInterval(cleanup));

  io.on('connection', socket => {
    let current: Room | undefined;
    function leave() {
      if (!current) return;
      socket.leave(current.id);
      if (current.disconnect(socket.id)) io.to(current.id).emit('room:update', current.view());
      current = undefined;
    }

    function enter(room: Room) {
      if (current !== room) leave();
      current = room;
      socket.join(room.id);
    }

    socket.on('room:create', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!validIdentity(payload)) return ack({ success: false, error: '无效玩家' });
      const room = rooms.createRoom(payload.sessionId, payload.displayName, socket.id);
      enter(room);
      ack({ success: true, room: room.view(), yourColor: room.players[0].color });
    });

    socket.on('room:join', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!validIdentity(payload)) return ack({ success: false, error: '无效玩家' });
      const result = rooms.joinRoom(payload.roomId, payload.sessionId, socket.id, payload.displayName);
      if (!result.success) return ack(result);
      const { room, player, previousSocketId } = result;
      if (previousSocketId && previousSocketId !== socket.id) {
        io.sockets.sockets.get(previousSocketId)?.leave(room.id);
      }
      enter(room);
      const view = room.view();
      ack({ success: true, room: view, yourColor: player.color });
      socket.to(room.id).emit('room:update', view);
    });

    socket.on('game:action', (action, ack) => {
      if (typeof ack !== 'function') return;
      const player = current?.players.find(p => p.socketId === socket.id);
      if (!current || !player) return ack({ success: false, error: '未加入房间' });
      const result = applyAction(current, player.color, action);
      ack(result);
      if (!result.success) return;
      current.lastActivityAt = Date.now();
      io.to(current.id).emit('room:update', current.view());
      if (action.type === 'respond') {
        socket.to(current.id).emit('game:response', { kind: action.kind, accepted: action.accept });
      }
    });
    socket.on('disconnect', leave);
  });
  return io;
}
