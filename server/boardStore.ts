import type { Progress, Ranking, Score, Stage } from '../src/lib/ai/campaign.js';
import type { BoardStore } from './leaderboard.js';
import { connectDatabase, databaseSchema } from './database.js';

export class PostgresBoard implements BoardStore {
  private readonly sql;
  private readonly schema;
  private readonly players;
  private readonly clears;
  private ready?: Promise<unknown>;

  constructor(url: string, preview = false) {
    this.sql = connectDatabase(url);
    this.schema = databaseSchema(preview);
    this.players = this.sql(this.schema + '.players');
    this.clears = this.sql(this.schema + '.clears');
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
      // Only the server-side database owner reads or writes these private tables.
      await sql`alter table ${this.players} enable row level security`;
      await sql`alter table ${this.clears} enable row level security`;
    }).catch(error => { this.ready = undefined; throw error; });
    return this.ready;
  }

  async record(id: string, name: string, stage: Stage, steps: number) {
    await this.init();
    return this.sql.begin(async sql => {
      if (stage.requires) {
        const [prior] = await sql`select 1 from ${this.clears} where player = ${id} and stage = ${stage.requires}`;
        if (!prior) return false;
      }
      await sql`insert into ${this.players} as p (id, name) values (${id}, ${name})
        on conflict (id) do update set name = excluded.name where p.name <> excluded.name`;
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
    const progress: Progress = {};
    for (const row of await sql`select stage, steps from ${this.clears} where player = ${id}`) {
      progress[row.stage] = row.steps;
    }
    const ranked = scores.map(({ name, steps, count, mine, rank }) => ({ name, steps, count, mine, rank }));
    return { rows: ranked.slice(0, 50), me: ranked.find(r => r.mine), total: scores[0]?.total ?? 0, progress };
  }

  close() { return this.sql.end(); }
}
