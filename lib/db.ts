import 'server-only';
import pg from 'pg';
import { pgConfig } from '@/supabase/pg-config.mjs';

// One pool per server process. DATABASE_URL: local Postgres, or on Vercel the
// Supabase pooled connection string (transaction mode, port 6543). Every request
// runs in one transaction (set local role / set_config(..., true)), so the
// transaction pooler is safe; pg uses no named prepared statements here.
const g = globalThis as unknown as { __walletPool?: pg.Pool };
export const pool: pg.Pool =
  g.__walletPool ?? (g.__walletPool = new pg.Pool(pgConfig(process.env.DATABASE_URL, {
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  })));

export type Db = pg.PoolClient;

/** Runs fn in a transaction as role wallet_app, limited by RLS to one business. */
export async function withBusiness<T>(businessId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('begin');
    await db.query('set local role wallet_app');
    await db.query("select set_config('app.business_id', $1, true)", [businessId]);
    const out = await fn(db);
    await db.query('commit');
    return out;
  } catch (e) {
    await db.query('rollback').catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

/** Runs fn as wallet_app with NO business chosen: only the security-definer lookups work. */
export async function withPublic<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('begin');
    await db.query('set local role wallet_app');
    const out = await fn(db);
    await db.query('commit');
    return out;
  } catch (e) {
    await db.query('rollback').catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}
