import type { IncomingMessage, ServerResponse } from 'node:http';
import { commandSchema } from '../src/lib/multiplayer/protocol.js';
import type { RoomResult } from '../src/types/multiplayer.js';
import { roomService } from './roomService.js';
import { MemoryStore, PostgresStore } from './roomStore.js';

function configure() {
  const env = process.env;
  const database = env.POSTGRES_URL || env.POSTGRES_PRISMA_URL || env.DATABASE_URL;
  if (!database) {
    if (env.VERCEL) throw new Error('Missing POSTGRES_URL');
    return roomService(new MemoryStore());
  }
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const store = new PostgresStore(database, env.VERCEL_ENV === 'preview');
  return roomService(store, url && key ? { url, key } : undefined);
}

async function readBody(req: IncomingMessage & { body?: unknown }) {
  const limit = 4096;
  if (Number(req.headers['content-length']) > limit) return;
  if (req.body !== undefined) return req.body;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export function createHandler(execute?: ReturnType<typeof roomService>) {
  return async function handle(req: IncomingMessage, res: ServerResponse) {
    function send(status: number, result: RoomResult) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(result));
    }
    if (req.method !== 'POST') return send(405, { success: false, error: '仅支持 POST' });
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
      return send(415, { success: false, error: '请使用 JSON' });
    }
    const command = commandSchema.safeParse(await readBody(req).catch(() => null));
    if (!command.success) return send(400, { success: false, error: '无效操作' });
    try {
      execute ??= configure();
      send(200, await execute(command.data));
    } catch (error) {
      console.error('Room service unavailable', (error as NodeJS.ErrnoException).code || 'configuration or storage error');
      send(503, { success: false, error: '联机服务暂不可用，请稍后重试。' });
    }
  };
}

export const handleRoom = createHandler();
