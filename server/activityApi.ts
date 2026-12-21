import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import type { Activity } from '../src/lib/activity.js';
import { bosses, levels } from '../src/lib/ai/settings.js';
import { getHeroById } from '../src/lib/heroes.js';
import { PlayerColor } from '../src/types/game.js';
import { connectDatabase, databaseUrl } from './database.js';
import { readBody } from './readBody.js';

const hero = z.string().max(32).refine(id => id === '' || !!getHeroById(id));
const match = z.strictObject({
  id: z.uuidv4(), mode: z.enum(['local', 'ai', 'campaign']), red: hero, black: hero,
  moves: z.int().min(0).max(10000), seconds: z.int().min(0).max(604800),
  human: z.enum(PlayerColor).optional(), difficulty: z.enum(Object.keys(levels) as (keyof typeof levels)[]).optional(),
  result: z.enum([PlayerColor.RED, PlayerColor.BLACK, 'draw']).optional(),
}).refine(m => {
  if (m.mode === 'local') return !m.human && !m.difficulty && !!m.red === !!m.black;
  if (!m.red || !m.black || !m.human || !m.difficulty) return false;
  if (m.mode === 'campaign' && (m.human !== 'red' || m.difficulty === 'novice')) return false;
  return bosses.some(b => b.id === (m.human === 'red' ? m.black : m.red));
});
export const activitySchema = z.strictObject({
  identity: z.string().regex(/^(guest|device):[a-f0-9]{64}$/),
  played: z.boolean(),
  match: match.optional(),
});

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export async function recordActivity(sql: ReturnType<typeof connectDatabase>, event: Activity) {
  // A device digest maps to its original guest, including after recovery on a new device.
  const [kind, digest] = event.identity.split(':');
  const id = kind === 'guest' ? digest : (await sql`
    select player from warlord_chess.player_access where kind='device' and digest=${digest}
  `)[0]?.player;
  if (!id) return;
  const visitor = hash('activity:' + id);
  const m = event.match;
  await sql`
    insert into warlord_chess.activity_days as d (day,visitor,played)
    values ((now() at time zone 'Asia/Shanghai')::date,${visitor},${event.played})
    on conflict(day,visitor) do update set last_seen=greatest(now(),d.last_seen), played=d.played or excluded.played
    where d.last_seen < now()-interval '20 seconds' or (excluded.played and not d.played)
  `;
  if (!m) return;
  // A finish can arrive before the initial beacon. Only a later finish after undo can replace a result.
  await sql`
    insert into warlord_chess.match_stats as g
      (mode,match_key,started_at,red,black,human,difficulty,moves,result,seconds)
    values (${m.mode},${hash('match:' + m.id)},now()-${m.seconds}::int * interval '1 second',
      ${m.red},${m.black},${m.human ?? null},${m.difficulty ?? null},${m.moves},
      ${m.result ?? null},${m.result ? m.seconds : null})
    on conflict(mode,match_key) do update
      set moves=excluded.moves, result=excluded.result, seconds=excluded.seconds
      where excluded.result is not null and (g.result is null or excluded.seconds >= g.seconds)
  `;
}

let db: ReturnType<typeof connectDatabase> | undefined;
export async function handleActivity(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const end = (status: number) => { res.writeHead(status); res.end(); };
  if (process.env.VERCEL_ENV !== 'production') return end(404);
  if (req.method !== 'POST') return end(405);
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return end(403);
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return end(415);
  const event = activitySchema.safeParse(await readBody(req, 1024).catch(() => null));
  if (!event.success) return end(400);
  try {
    const url = databaseUrl();
    if (!url) return end(503);
    db ??= connectDatabase(url);
    await recordActivity(db, event.data);
    end(204);
  } catch {
    console.warn('Activity storage unavailable');
    end(503);
  }
}
