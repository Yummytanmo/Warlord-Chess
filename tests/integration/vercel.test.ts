import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import handler from '../../api/room';
import { ROOM_PATH } from '@/types/multiplayer';

it('serves same-origin POST commands without a socket upgrade and prevents caching', async () => {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const url = 'http://127.0.0.1:' + port + ROOM_PATH;
  try {
    expect((await fetch(url)).status).toBe(405);
    expect((await fetch(url, { method: 'POST', body: '{}' })).status).toBe(415);
    const send = (body: string) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    for (const body of ['{', 'x'.repeat(5000), '{}']) expect((await send(body)).status).toBe(400);
    const response = await send(JSON.stringify({ op: 'create', sessionId: 'host', requestId: crypto.randomUUID() }));
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ success: true, yourColor: 'red' });
  } finally {
    server.close();
  }
});
