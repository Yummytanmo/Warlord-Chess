import postgres from 'postgres';
import { supabaseCA } from './supabaseCA.js';
import { expiry, type RoomData } from './roomManager.js';

interface RoomRecord {
  data: RoomData;
  generation: number;
}

export interface RoomStore {
  create(key: string, data: RoomData): Promise<RoomData | undefined>;
  seatsAt?(id: string, revision: number): Promise<RoomData['players'] | undefined>;
  load(id: string): Promise<RoomRecord | undefined>;
  save(record: RoomRecord, notify: boolean): Promise<boolean>;
}

// Use the same serialization and compare-and-swap semantics in local development.
export class MemoryStore implements RoomStore {
  private rooms = new Map<string, RoomRecord & { key: string; expires: number }>();

  async create(key: string, data: RoomData) {
    for (const [id, room] of this.rooms) {
      if (room.expires <= Date.now()) this.rooms.delete(id);
      else if (room.key === key) return room.data;
      else if (room.data.code === data.code) return;
    }
    this.rooms.set(data.id, { key, generation: 1, data: copy(data), expires: expiry(data) });
    return data;
  }

  async load(id: string) {
    const room = this.rooms.get(id) ?? [...this.rooms.values()].find(r => r.data.code === id);
    if (room && room.expires > Date.now()) return copy(room);
    return undefined;
  }

  async save({ data, generation }: RoomRecord) {
    const room = this.rooms.get(data.id);
    if (!room || room.expires <= Date.now() || room.generation !== generation) return false;
    this.rooms.set(data.id, { ...room, data: copy(data), generation: generation + 1, expires: expiry(data) });
    return true;
  }
}

function copy<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

export class PostgresStore implements RoomStore {
  private sql;
  private readonly schema;
  private readonly rooms;
  private ready?: Promise<unknown>;

  constructor(url: string, preview = false) {
    const connection = new URL(url);
    // Prisma's pooler options are not PostgreSQL startup parameters.
    for (const key of ['pgbouncer', 'connection_limit', 'pool_timeout']) connection.searchParams.delete(key);
    const pooler = connection.hostname.endsWith('.pooler.supabase.com');
    this.sql = postgres(connection.toString(), {
      ssl: pooler ? { ca: supabaseCA, rejectUnauthorized: true } : undefined,
      max: 2, idle_timeout: 15, connect_timeout: 6, prepare: false, onnotice: () => {},
    });
    // Vercel Preview and Production can share a Supabase instance. Keep their room codes,
    // reconnect credentials and expiry cleanup in separate tables.
    this.schema = preview ? 'warlord_chess_preview' : 'warlord_chess';
    this.rooms = this.sql(this.schema + '.rooms');
  }

  private async init() {
    this.ready ??= this.sql.begin(async sql => {
      await sql`select pg_advisory_xact_lock(hashtext(${this.schema + '.rooms'}))`;
      await sql`create schema if not exists ${sql(this.schema)}`;
      await sql`create table if not exists ${this.rooms} (
        id text primary key, code text unique not null, create_key text unique not null,
        generation integer not null default 1, data jsonb not null, expires_at timestamptz not null
      )`;
      await sql`create index if not exists room_expiry on ${this.rooms} (expires_at)`;
    }).catch(error => { this.ready = undefined; throw error; });
    await this.ready;
  }

  async create(key: string, data: RoomData) {
    await this.init();
    const sql = this.sql;
    await sql`delete from ${this.rooms} where expires_at <= now()`;
    const [row] = await sql`
      insert into ${this.rooms} (id, code, create_key, data, expires_at)
      values (${data.id}, ${data.code}, ${key}, ${JSON.stringify(data)}::text::jsonb, ${new Date(expiry(data))})
      on conflict do nothing returning data`;
    if (row) return row.data as RoomData;
    const [retry] = await sql`select data from ${this.rooms} where create_key = ${key}`;
    return retry?.data as RoomData | undefined;
  }

  // Most sync requests can skip transferring and decoding a whole board and move log.
  async seatsAt(id: string, revision: number) {
    await this.init();
    const [row] = await this.sql`select data->'players' as players from ${this.rooms}
      where id = ${id} and expires_at > now() and data->>'revision' = ${String(revision)}
      and (data->'clock'->>'deadline' is null or (data->'clock'->>'deadline')::bigint > extract(epoch from now()) * 1000)`;
    return row?.players as RoomData['players'] | undefined;
  }

  async load(id: string) {
    await this.init();
    const sql = this.sql;
    const where = id.length === 6 ? sql`code = ${id}` : sql`id = ${id}`;
    const [row] = await sql<RoomRecord[]>`select generation, data from ${this.rooms}
      where ${where} and expires_at > now()`;
    return row;
  }

  async save({ generation, data }: RoomRecord, notify: boolean) {
    const sql = this.sql;
    const result = await sql`
      update ${this.rooms} set data = ${JSON.stringify(data)}::text::jsonb,
        generation = generation + 1, expires_at = ${new Date(expiry(data))}
      where id = ${data.id} and generation = ${generation} and expires_at > now()`;
    if (notify && result.count) {
      // A failed broadcast must never roll back or retry an already committed turn.
      await sql`select realtime.send('{}'::jsonb, 'changed', ${data.topic}, false)`
        .catch(() => console.warn('Realtime unavailable, using HTTP sync'));
    }
    return result.count === 1;
  }

  close() { return this.sql.end(); }
}
