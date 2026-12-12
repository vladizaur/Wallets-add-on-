// Local Postgres 17 without Docker (embedded-postgres). Data in supabase/.local-pg.
// Starts the server, applies migrations + seed, and keeps running until Ctrl-C.
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { migrate } from './migrate.mjs';
import { loadEnv } from './env.mjs';

loadEnv();

const port = Number(process.env.LOCAL_PG_PORT || 54329);
const databaseDir = path.join(import.meta.dirname, '.local-pg');
const fresh = !fs.existsSync(path.join(databaseDir, 'PG_VERSION'));
const pgServer = new EmbeddedPostgres({
  databaseDir, port, user: 'postgres', password: 'postgres', persistent: true,
  onLog: () => {}, onError: (e) => console.error(String(e)),
});
if (fresh) await pgServer.initialise();
await pgServer.start();
if (fresh) await pgServer.createDatabase('wallet');
const url = `postgres://postgres:postgres@127.0.0.1:${port}/wallet`;
await migrate(url, { devSeed: true });
console.log(`local postgres ready: ${url}`);
const stop = async () => { await pgServer.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
