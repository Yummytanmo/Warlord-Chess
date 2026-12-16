import type { Progress, Ranking, Score, Stage } from '../src/lib/ai/campaign.js';
import type { BoardStore, Grant } from './leaderboard.js';
import { connectDatabase, databaseSchema } from './database.js';

export class PostgresBoard implements BoardStore {
  private readonly sql;
  private readonly schema;
  private readonly players;
  private readonly clears;
  private readonly access;
  private ready?: Promise<unknown>;

  constructor(url: string, preview = false) {
    this.sql = connectDatabase(url);
    this.schema = databaseSchema(preview);
    this.players = this.sql(this.schema + '.players');
    this.clears = this.sql(this.schema + '.clears');
    this.access = this.sql(this.schema + '.player_access');
  }

  private init() {
    this.ready ??= this.sql.begin(async sql => {
      await sql`select pg_advisory_xact_lock(hashtext(${this.schema + '.rooms'}))`;
      await sql`create schema if not exists ${sql(this.schema)}`;
      await sql`create table if not exists ${this.players} (
        id text primary key, name text not null
      )`;
      await sql`create table if not exists ${this.clears} (
        player text not null references ${this.players}(id), stage text not null, hero text not null,
        steps integer not null check (steps > 0), achieved timestamptz not null default now(),
        primary key (player, stage)
      )`;
      await sql`create index if not exists hero_clears on ${this.clears} (hero, player)`;
      await sql`create table if not exists ${this.access} (
        digest text primary key, player text not null references ${this.players}(id) on delete cascade,
        kind text not null check (kind in ('recovery', 'wechat', 'device'))
      )`;
      await sql`create index if not exists access_by_player on ${this.access} (player, kind)`;
      await sql`create unique index if not exists one_recovery on ${this.access} (player) where kind = 'recovery'`;
      // Only the server-side database owner reads or writes these private tables.
      await sql`alter table ${this.players} enable row level security`;
      await sql`alter table ${this.clears} enable row level security`;
      await sql`alter table ${this.access} enable row level security`;
    }).catch(error => { this.ready = undefined; throw error; });
    return this.ready;
  }

  async profile(id: string) {
    await this.init();
    const [player] = await this.sql`select name,
      exists (select 1 from ${this.access} where player = ${id} and kind = 'wechat') as wechat,
      exists (select 1 from ${this.access} where player = ${id} and kind = 'recovery') as backup
      from ${this.players} where id = ${id}`;
    return { name: player?.name, wechat: !!player?.wechat, backedUp: !!player?.backup,
      progress: player ? await this.progress(id) : {} };
  }

  async backup(id: string, name: string, hash: string) {
    await this.init();
    await this.sql.begin(async sql => {
      await sql`insert into ${this.players} (id, name) values (${id}, ${name}) on conflict do nothing`;
      await sql`insert into ${this.access} (digest, player, kind) values (${hash}, ${id}, 'recovery')
        on conflict (player) where kind = 'recovery' do update set digest = excluded.digest`;
    });
  }

  async signIn(grant: Grant, device: string) {
    await this.init();
    return this.sql.begin(async sql => {
      // Concurrent first sign-ins must claim the same profile even with distinct guest keys.
      if (grant.kind === 'wechat') await sql`select pg_advisory_xact_lock(hashtext(${this.schema + '.wechat'}))`;
      const owners = await sql`select player from ${this.access}
        where kind = ${grant.kind} and digest in ${sql(grant.claims)} for update`;
      if (owners.some(row => row.player !== owners[0].player)) return;
      let id: string | undefined = owners[0]?.player;
      if (!id) {
        if (grant.kind !== 'wechat') return;
        const bound = await sql`select 1 from ${this.access} where player = ${grant.guest} and kind = 'wechat'`;
        if (bound.length) return;
        id = grant.guest;
        await sql`insert into ${this.players} (id, name) values (${id}, ${grant.name}) on conflict do nothing`;
      }
      if (grant.kind === 'wechat') {
        const entries = grant.claims.map(digest => ({ digest, player: id, kind: 'wechat' }));
        await sql`insert into ${this.access} ${sql(entries)} on conflict do nothing`;
      }
      await sql`insert into ${this.access} (digest, player, kind) values (${device}, ${id}, 'device')`;
      return id;
    });
  }

  async device(hash: string) {
    await this.init();
    const [row] = await this.sql`select player from ${this.access} where kind = 'device' and digest = ${hash}`;
    return row?.player as string | undefined;
  }

  async logout(hash: string) {
    await this.init();
    await this.sql`delete from ${this.access} where kind = 'device' and digest = ${hash}`;
  }

  private async progress(id: string) {
    const progress: Progress = {};
    for (const row of await this.sql`select stage, steps from ${this.clears} where player = ${id}`) {
      progress[row.stage] = row.steps;
    }
    return progress;
  }

  async record(id: string, name: string, stage: Stage, steps: number) {
    await this.init();
    return this.sql.begin(async sql => {
      if (stage.requires) {
        const [prior] = await sql`select 1 from ${this.clears} where player = ${id} and stage = ${stage.requires}`;
        if (!prior) return false;
      }
      await sql`insert into ${this.players} (id, name) values (${id}, ${name}) on conflict do nothing`;
      await sql`insert into ${this.clears} as c (player, stage, hero, steps)
        values (${id}, ${stage.key}, ${stage.heroId}, ${steps})
        on conflict (player, stage) do update set steps = excluded.steps, achieved = now()
        where c.steps > excluded.steps`;
      return true;
    });
  }

  async rename(id: string, name: string) {
    await this.init();
    await this.sql`update ${this.players} set name = ${name} where id = ${id}`;
  }

  async read(id: string, hero?: string): Promise<Ranking> {
    await this.init();
    const sql = this.sql;
    const scores = await sql<(Score & { total: number })[]>`
      with totals as (
        select player, count(*)::int as count, sum(steps)::int as steps, max(achieved) as achieved
        from ${this.clears} ${hero ? sql`where hero = ${hero}` : sql``} group by player
      ), ranked as (
        select player, count, steps, count(*) over ()::int as total,
          row_number() over (order by count desc, steps, achieved, player)::int as rank
        from totals
      )
      select name, count, steps, total, rank, player = ${id} as mine
      from ranked join ${this.players} on id = player
      where rank <= 50 or player = ${id} order by rank`;
    const progress = await this.progress(id);
    const ranked = scores.map(({ name, steps, count, mine, rank }) => ({ name, steps, count, mine, rank }));
    return { rows: ranked.slice(0, 50), me: ranked.find(r => r.mine), total: scores[0]?.total ?? 0, progress };
  }

  close() { return this.sql.end(); }
}
