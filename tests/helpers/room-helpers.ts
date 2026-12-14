import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect } from 'vitest';
import { createHandler } from '../../server/roomApi';
import { roomService } from '../../server/roomService';
import { MemoryStore, PostgresStore } from '../../server/roomStore';
import { ROOM_PATH, type GameAction, type RoomResult } from '@/types/multiplayer';
import type { RoomCommand } from '@/lib/multiplayer/protocol';

export function joined(result: RoomResult) {
  if (!result.success) throw new Error(result.error);
  if (!result.room) throw new Error('No room returned');
  return result.room;
}

class Client {
  roomId = '';
  revision = 0;
  constructor(private url: string, readonly sessionId: string) {}

  async send(command: RoomCommand): Promise<RoomResult> {
    const response = await fetch(this.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
    });
    const result: RoomResult = await response.json();
    if (result.success && result.room) {
      this.roomId = result.room.id;
      this.revision = result.room.revision;
    }
    return result;
  }

  create(displayName?: string, requestId: string = randomUUID()) {
    return this.send({ op: 'create', sessionId: this.sessionId, displayName, requestId });
  }
  join(roomId: string) {
    return this.send({ op: 'join', sessionId: this.sessionId, roomId });
  }
  act(action: GameAction, revision = this.revision) {
    return this.send({ op: 'act', sessionId: this.sessionId, roomId: this.roomId, action, revision });
  }
  sync(revision = 0) {
    return this.send({ op: 'sync', sessionId: this.sessionId, roomId: this.roomId, revision });
  }
}

export function useTestServer() {
  const db = process.env.TEST_POSTGRES_URL;
  const local = new MemoryStore();
  const stores = [0, 1].map(() => db ? new PostgresStore(db) : local);
  const servers = stores.map(store => createServer(createHandler(roomService(store))));
  beforeAll(async () => {
    for (const server of servers) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    }
  });
  afterAll(async () => {
    for (const server of servers) server.close();
    for (const store of stores) if (store instanceof PostgresStore) await store.close();
  });

  function connect(sessionId: string, instance = 0) {
    const { port } = servers[instance].address() as AddressInfo;
    return new Client(`http://127.0.0.1:${port}${ROOM_PATH}`, sessionId);
  }

  async function pair() {
    const red = connect('red');
    const black = connect('black', 1);
    const { id } = joined(await red.create());
    const room = joined(await black.join(id));
    expect(joined(await red.sync())).toEqual(room);
    return { red, black, id };
  }
  return { connect, pair };
}

export async function act(sender: Client, peer: Client, action: GameAction) {
  const room = joined(await sender.act(action));
  expect(joined(await peer.sync())).toEqual(room);
  return room;
}
