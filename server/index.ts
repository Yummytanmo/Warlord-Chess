import { createServer } from 'node:http';
import sirv from 'sirv';
import { ROOM_PATH } from '../src/types/multiplayer.js';
import { handleRoom } from './roomApi.js';
import { handleLeaderboard } from './leaderboardApi.js';
import { boardPath } from '../src/lib/ai/campaign.js';
import { handleAdmin } from './adminApi.js';
import { adminPath } from '../src/types/admin.js';

const port = Number(process.env.PORT || 3000);
const serve = sirv('dist/client', { single: true, etag: true });
createServer((req, res) => {
  if (req.url === adminPath) return void handleAdmin(req, res);
  if (req.url === ROOM_PATH) return void handleRoom(req, res);
  if (req.url === boardPath) return void handleLeaderboard(req, res);
  serve(req, res);
}).listen(port, () => console.log(`楚汉棋战 http://localhost:${port}`));
