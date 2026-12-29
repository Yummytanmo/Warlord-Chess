import type { Progress, Ranking, Score, Stage } from '../src/lib/ai/campaign.js';
import type { PieceSkin } from '../src/lib/player.js';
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
      await sql`alter table ${this.players} add column if not exists email_identity text`;
      await sql`alter table ${this.players} add column if not exists avatar text`;
      await sql`alter table ${this.players} add column if not exists wechat_identity text`;
      await sql`create unique index if not exists player_wechat on ${this.players} (wechat_identity)`;
      await sql`alter table ${this.players} add column if not exists piece_skin text`;
      await sql`create unique index if not exists player_email on ${this.players} (email_identity)`;
      await sql`create table if not exists ${this.clears} (
        player text not null references ${this.players}(id), stage text not null, hero text not null,
        steps integer not null check (steps > 0), achieved timestamptz not null default now(),
        primary key (player, stage)
      )`;
      await sql`create index if not exists hero_clears on ${this.clears} (hero, player)`;
      await sql`create table if not exists ${this.access} (
        digest text primary key, player text not null references ${this.players}(id) on delete cascade,
        kind text not null check (kind in ('recovery', 'device'))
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
    const [player] = await this.sql`select name, avatar, piece_skin, email_identity is not null as bound, wechat_identity is not null as wechat,
      exists (select 1 from ${this.access} where player = ${id} and kind = 'recovery') as backup
      from ${this.players} where id = ${id}`;
    return { name: player?.name, avatar: player?.avatar ?? null, emailBound: !!player?.bound, ...(player?.wechat ? { wechatBound: true } : {}), backedUp: !!player?.backup,
      pieceSkin: player?.piece_skin ?? undefined, progress: player ? await this.progress(id) : {} };
  }

  async setAvatar(id: string, avatar: string | null) {
    await this.init();
    await this.sql`update ${this.players} set avatar = ${avatar} where id = ${id}`;
  }

  async equip(id: string, skin: PieceSkin) {
    await this.init();
    const rows = await this.sql`update ${this.players} set piece_skin = ${skin}
      where id = ${id} and (email_identity is not null or wechat_identity is not null) returning id`;
    return rows.length === 1;
  }

  async equippedSkin(hash: string, device: boolean): Promise<PieceSkin | undefined> {
    await this.init();
    const sql = this.sql;
    const id = device ? sql`(select player from ${this.access} where kind = 'device' and digest = ${hash})` : hash;
    const [row] = await sql`select piece_skin from ${this.players} where id = ${id} and (email_identity is not null or wechat_identity is not null)`;
    return row?.piece_skin ?? undefined;
  }

  async emailOwner(hash: string) {
    await this.init();
    const [row] = await this.sql`select id from ${this.players} where email_identity = ${hash}`;
    return row?.id as string | undefined;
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
      let id: string | undefined;
      if (grant.kind === 'recovery') {
        const [row] = await sql`select player from ${this.access}
          where kind = 'recovery' and digest = ${grant.hash} for update`;
        id = row?.player;
      } else if (grant.kind === 'wechat') {
        // Serialize simultaneous first logins, and never reassign an identity.
        await sql`select pg_advisory_xact_lock(hashtext(${grant.hash}))`;
        const [owner] = await sql`select id from ${this.players} where wechat_identity = ${grant.hash}`;
        id = owner?.id;
        if (id && grant.link && id !== grant.guest) return;
        if (!id) {
          const [saved] = await sql`insert into ${this.players} as p (id, name, wechat_identity)
            values (${grant.guest}, ${grant.name}, ${grant.hash})
            on conflict (id) do update set wechat_identity = excluded.wechat_identity
            where p.wechat_identity is null and (p.email_identity is null or ${grant.link}) returning id`;
          id = saved?.id;
        }
      } else {
        if (grant.kind === 'bind') await sql`select pg_advisory_xact_lock(hashtext(${grant.hash}))`;
        const [row] = await sql`select id from ${this.players} where email_identity = ${grant.hash}`;
        id = row?.id;
        if (grant.kind === 'bind') {
          if (id && id !== grant.guest) return;
          const [saved] = await sql`insert into ${this.players} as p (id, name, email_identity)
            values (${grant.guest}, ${grant.name}, ${grant.hash})
            on conflict (id) do update set email_identity = excluded.email_identity
            where p.email_identity is null or p.email_identity = excluded.email_identity returning id`;
          id = saved?.id;
        }
      }
      if (!id) return;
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
