import postgres from 'postgres';
import { supabaseCA } from './supabaseCA.js';

export function databaseSchema(preview: boolean) {
  return preview ? 'warlord_chess_preview' : 'warlord_chess';
}

export function databaseUrl() {
  return process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || process.env.DATABASE_URL;
}

export function connectDatabase(url: string) {
  const connection = new URL(url);
  // Prisma's pooler options are not PostgreSQL startup parameters.
  for (const key of ['pgbouncer', 'connection_limit', 'pool_timeout']) connection.searchParams.delete(key);
  const pooler = connection.hostname.endsWith('.pooler.supabase.com');
  return postgres(connection.toString(), {
    ssl: pooler ? { ca: supabaseCA, rejectUnauthorized: true } : undefined,
    max: 2, idle_timeout: 15, connect_timeout: 6, prepare: false, onnotice: () => {},
  });
}
