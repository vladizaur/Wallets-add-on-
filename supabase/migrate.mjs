// Applies supabase/migrations/*.sql in order (tracked in _migrations), then seed.sql.
// Usage: DATABASE_URL=postgres://... node supabase/migrate.mjs
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { loadEnv } from './env.mjs';

export async function migrate(url) {
  const dir = path.join(import.meta.dirname, 'migrations');
  const client = new pg.Client({ connectionString: url });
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
  } finally {
    await client.end();
  }
}

if (process.argv[1] === import.meta.filename) {
  loadEnv();
  await migrate(process.env.DATABASE_URL);
}
