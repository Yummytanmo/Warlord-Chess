import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { attachGameServer } from '../../server/socketServer';
import {
  SOCKET_PATH, type ClientEvents, type GameAction, type RoomResult, type RoomView, type ServerEvents,
} from '@/types/multiplayer';

type Client = Socket<ServerEvents, ClientEvents>;

export function useTestServer() {
  const http = createServer();
  const server = attachGameServer(http);
  const clients: Client[] = [];

  beforeAll(async () => {
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
  });
  afterEach(() => clients.splice(0).forEach(client => client.disconnect()));
  afterAll(async () => { await server.close(); });

  async function connect() {
    const { port } = http.address() as AddressInfo;
    const client: Client = io(`http://127.0.0.1:${port}`, {
      path: SOCKET_PATH, transports: ['websocket'], reconnection: false, ackTimeout: 2000,
    });
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
    return client;
  }

  async function pair() {
    const [red, black] = await Promise.all([connect(), connect()]);
    const room = joined(await red.emitWithAck('room:create', { sessionId: 'red' })).room;
    const update = nextUpdate(red);
    const result = joined(await black.emitWithAck('room:join', { sessionId: 'black', roomId: room.id }));
    expect(await update).toEqual(result.room);
    return { red, black, id: room.id };
  }
  return { connect, pair };
}

export function joined(result: RoomResult) {
  if (!result.success) throw new Error(result.error);
  return result;
}

export function nextUpdate(client: Client) {
  return new Promise<RoomView>(resolve => client.once('room:update', resolve));
}

export async function act(sender: Client, peer: Client, action: GameAction) {
  const first = nextUpdate(sender);
  const second = nextUpdate(peer);
  expect(await sender.emitWithAck('game:action', action)).toEqual({ success: true });
  const room = await first;
  expect(await second).toEqual(room);
  return room;
}
