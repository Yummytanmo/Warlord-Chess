import { readBody } from './readBody.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { commandSchema } from '../src/lib/multiplayer/protocol.js';
import type { RoomResult } from '../src/types/multiplayer.js';
import { roomService } from './roomService.js';
import { databaseUrl } from './database.js';
import { MemoryStore, PostgresStore } from './roomStore.js';
import { playerBoard } from './leaderboardApi.js';
import { hash } from './roomManager.js';

async function equippedSkin(key: string) {
  const skin = await playerBoard().equippedSkin(hash(key), key.startsWith('d1_'));
  // The default appearance is identical for guests and registered players.
  return skin === 'jade' ? skin : undefined;
}

function configure() {
  const env = process.env;
  const database = databaseUrl();
  if (!database) {
    if (env.VERCEL) throw new Error('Missing POSTGRES_URL');
    return roomService(new MemoryStore(), undefined, equippedSkin);
  }
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const store = new PostgresStore(database, env.VERCEL_ENV === 'preview');
  return roomService(store, url && key ? { url, key } : undefined, equippedSkin);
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
