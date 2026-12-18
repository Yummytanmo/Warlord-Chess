import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { maxPasswordLength } from '../src/lib/player.js';
import { ranges, type RangeDays, type Report } from '../src/types/admin.js';
import { connectDatabase, databaseUrl } from './database.js';
import { digest, sendEmailCode, withVerifiedEmail } from './emailAuth.js';
import { readBody } from './readBody.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const login = { op: z.literal('login'), email, remember: z.boolean().optional() };
const request = z.union([
  z.strictObject({ op: z.literal('code'), email }),
  z.strictObject({ ...login, code: z.string().regex(/^\d{6,10}$/) }),
  z.strictObject({ ...login, password: z.string().min(1).max(maxPasswordLength) }),
  z.strictObject({ op: z.literal('stats'), days: z.literal(ranges) }),
  z.strictObject({ op: z.literal('logout') }),
]);
const cookie = '__Host-wc-admin';
let db: ReturnType<typeof connectDatabase> | undefined;

// Only grouped results leave the database. JSON keeps dates in Shanghai calendar
// days and counts numeric, including Postgres bigint aggregates.
export async function report(sql: ReturnType<typeof connectDatabase>, days: RangeDays) {
  const [row] = await sql<{ report: Report }[]>`
    with period as (
      select today, today - (${days}::int - 1) as since
      from (select (now() at time zone 'Asia/Shanghai')::date as today) dates
    ), registered as (
      -- Match the visitor hash in recordActivity. Binding preserves the original
      -- player id, so all days use the profile's current email binding.
      select encode(sha256(convert_to('activity:' || id, 'UTF8')), 'hex') as visitor
      from warlord_chess.players where email_identity is not null
    ), activity as (
      select a.*, case when r.visitor is null then 'guest' else 'registered' end as kind
      from warlord_chess.activity_days a left join registered r using (visitor)
      cross join period where day between least(since, today - 29) and today
    ), audience as (
      select kind,
        count(distinct visitor) filter (where last_seen >= now() - interval '90 seconds') as online,
        count(visitor) filter (where day = today) as visitors,
        count(visitor) filter (where day = today and played) as dau,
        count(distinct visitor) filter (where day >= today - 6 and played) as wau,
        count(distinct visitor) filter (where day >= today - 29 and played) as mau,
        count(distinct visitor) filter (where day >= since) as period_visitors,
        count(distinct visitor) filter (where day >= since and played) as period_active
      from (values ('guest'), ('registered')) kinds(kind)
      left join activity using (kind) cross join period group by kind
    ), bound_daily as (
      select day, count(*) as registered_visitors, count(*) filter (where played) as registered_dau
      from activity where kind = 'registered' group by day
    ),
    daily as (
      select day, visitors, dau, wau, mau, created_rooms, paired_rooms, started, finished,
        online_games, local_games, free_ai, campaign_attempts, campaign_clears,
        coalesce(registered_visitors, 0) as registered_visitors, coalesce(registered_dau, 0) as registered_dau
      from warlord_chess.stats_daily left join bound_daily using (day) cross join period where day >= since
    ), matches as (
      select mode, human, red, black, difficulty, count(*) as started, count(result) as finished,
        count(*) filter (where result='red') as red_wins,
        count(*) filter (where result='black') as black_wins, coalesce(sum(seconds),0) as seconds
      from warlord_chess.match_stats, period
      where started_at >= (since::timestamp at time zone 'Asia/Shanghai')
      group by mode, human, red, black, difficulty
    ), retention as (
      select first_day, new_players, day1_pct, day7_pct
      from warlord_chess.stats_retention, period where first_day >= since
    )
    select json_build_object(
      'updated', to_char(now() at time zone 'Asia/Shanghai','MM-DD HH24:MI:SS'),
      'registered_total', (select count(*) from registered),
      'audience', (select json_object_agg(kind, to_jsonb(a) - 'kind') from audience a),
      'live', (select row_to_json(l) from warlord_chess.stats_live l),
      'daily', (select json_agg(d order by day) from daily d),
      'matches', coalesce((select json_agg(m) from matches m),'[]'),
      'retention', coalesce((select json_agg(r order by first_day desc) from retention r),'[]')
    ) as report`;
  return row.report;
}

export async function handleAdmin(req: IncomingMessage, res: ServerResponse) {
  function send(status: number, body: object = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(body));
  }
  const allowed = email.safeParse(process.env.ADMIN_EMAIL);
  if (process.env.VERCEL_ENV !== 'production' || !allowed.success) return send(404);
  if (req.method !== 'POST') return send(405);
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415);
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return send(403);
  const parsed = request.safeParse(await readBody(req, 1024).catch(() => null));
  if (!parsed.success) return send(400);
  const cmd = parsed.data;
  const hash = (token: string) => digest('admin:' + allowed.data + ':' + token);
  const setCookie = (value: string, seconds: number) => res.setHeader('Set-Cookie',
    `${cookie}=${value}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Strict`);
  const token = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const valid = token && /^[a-f0-9]{64}$/.test(token);
  try {
    if (cmd.op === 'code') {
      // Do not disclose the allowlisted address or create a Supabase account.
      if (cmd.email === allowed.data) await sendEmailCode(cmd.email, false);
      return send(200);
    }
    if (cmd.op === 'stats' && !valid) return send(401);
    const url = databaseUrl();
    if (!url) return send(503);
    const sql = db ??= connectDatabase(url);
    if (cmd.op === 'login') {
      if (cmd.email !== allowed.data) return send(401);
      const proof = 'password' in cmd ? { password: cmd.password } : { code: cmd.code };
      const seconds = cmd.remember ? 30 * 86400 : 30 * 60;
      const result = await withVerifiedEmail(cmd.email, proof, async () => {
        const session = randomBytes(32).toString('hex');
        await sql`delete from warlord_chess.admin_sessions
          where expires_at <= now() or token_hash = ${valid ? hash(token) : null}`;
        await sql`insert into warlord_chess.admin_sessions(token_hash, expires_at)
          values (${hash(session)}, now() + ${seconds}::int * interval '1 second')`;
        return { session };
      });
      if (!('session' in result)) return send(401);
      setCookie(result.session, seconds);
      return send(200);
    }
    if (cmd.op === 'logout') {
      if (valid) await sql`delete from warlord_chess.admin_sessions where token_hash = ${hash(token)}`;
      setCookie('', 0);
      return send(200);
    }
    const [session] = await sql`select 1 from warlord_chess.admin_sessions
      where token_hash = ${hash(token!)} and expires_at > now()`;
    if (!session) return send(401);
    return send(200, await report(sql, cmd.days));
  } catch {
    return send(503);
  }
}
