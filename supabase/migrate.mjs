// Applies supabase/migrations/*.sql in order (tracked in _migrations), then seed.sql.
// seed-dev.sql (dev staff PINs) only with --dev-seed AND a localhost database.
// Usage: DATABASE_URL=postgres://... node supabase/migrate.mjs [--dev-seed]
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { loadEnv } from './env.mjs';
import { pgConfig } from './pg-config.mjs';

export async function migrate(url, { devSeed = false } = {}) {
  const dir = path.join(import.meta.dirname, 'migrations');
  const client = new pg.Client(pgConfig(url));
  await client.connect();
  try {
    await client.query('create table if not exists _migrations (name text primary key, applied_at timestamptz default now())');
    const done = new Set((await client.query('select name from _migrations')).rows.map(r => r.name));
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await client.query('begin');
      await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await client.query('insert into _migrations(name) values ($1)', [f]);
      await client.query('commit');
      console.log('applied', f);
    }
    await client.query(fs.readFileSync(path.join(import.meta.dirname, 'seed.sql'), 'utf8'));
    console.log('seed ok');
    const local = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(new URL(url).hostname);
    if (devSeed && local) {
      await client.query(fs.readFileSync(path.join(import.meta.dirname, 'seed-dev.sql'), 'utf8'));
      console.log('dev seed ok (dev staff PINs, local only)');
    } else if (devSeed) {
      console.log('dev seed SKIPPED: not a localhost database');
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] === import.meta.filename) {
  loadEnv();
  await migrate(process.env.DATABASE_URL, { devSeed: process.argv.includes('--dev-seed') });
}
