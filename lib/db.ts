import 'server-only';
import pg from 'pg';

// One pool per server process. DATABASE_URL points at local Postgres now and at
// Supabase Postgres at deploy (stage 6).
const g = globalThis as unknown as { __walletPool?: pg.Pool };
export const pool: pg.Pool =
  g.__walletPool ?? (g.__walletPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 }));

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
