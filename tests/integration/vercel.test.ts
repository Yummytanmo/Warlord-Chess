import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import { expect, it } from 'vitest';
import server from '../../api/socket/io';
import { SOCKET_PATH } from '@/types/multiplayer';

it('serves Socket.IO on the exact Vercel function path without HTTP polling', async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const connect = () => io('http://127.0.0.1:' + port, {
    path: SOCKET_PATH, addTrailingSlash: false, transports: ['websocket'],
    reconnection: false, ackTimeout: 3000,
  });
  const host = connect();
  const guest = connect();
  try {
    const { room } = await host.emitWithAck('room:create', { sessionId: 'host' });
    const joined = await guest.emitWithAck('room:join', { sessionId: 'guest', roomId: room.id });
    expect(joined.yourColor).toBe('black');
    expect(joined.room.players).toHaveLength(2);
  } finally {
    host.disconnect();
    guest.disconnect();
    server.close();
    await once(server, 'close');
  }
});
