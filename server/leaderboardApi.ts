import type { IncomingMessage, ServerResponse } from 'node:http';
import { databaseUrl } from './database.js';
import { PostgresBoard } from './boardStore.js';
import { leaderboard, MemoryBoard, type BoardStore } from './leaderboard.js';
import { readBody } from './readBody.js';

function configure() {
  const url = databaseUrl();
  if (url) return new PostgresBoard(url, process.env.VERCEL_ENV === 'preview');
  if (process.env.VERCEL) throw new Error('Missing database');
  return new MemoryBoard();
}

let shared: BoardStore | undefined;
export function playerBoard() {
  return shared ??= configure();
}

export function createBoardHandler(store?: BoardStore) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    function send(status: number, data: unknown) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    }
    if (req.method !== 'POST') return send(405, { error: '仅支持 POST' });
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, { error: '请使用 JSON' });
    const body = await readBody(req, 192 * 1024).catch(() => null);
    try {
      store ??= playerBoard();
      const result = await leaderboard(store, body);
      send('error' in result ? 400 : 200, result);
    } catch (error) {
      console.error('Leaderboard unavailable', (error as NodeJS.ErrnoException).code || 'database unavailable');
      send(503, { error: '排行榜暂时不可用' });
    }
  };
}

export const handleLeaderboard = createBoardHandler();
