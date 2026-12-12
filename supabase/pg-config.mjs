// pg connection settings for local Postgres and Supabase (shared by the app and migrate.mjs).
// Local hosts: plain connection. Any other host (Supabase): TLS on. With
// DATABASE_CA_CERT (the PEM from Supabase > Database > SSL) the server cert is
// verified; without it the link is still encrypted but not verified.
// sslmode=... in the URL is removed, because pg would let it override these settings.
export function pgConfig(url, extra = {}) {
  if (!url) throw new Error('DATABASE_URL missing');
  const u = new URL(url);
  const local = ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(u.hostname);
  if (local) return { connectionString: url, ...extra };
  for (const k of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat']) u.searchParams.delete(k);
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, '\n');
  return {
    connectionString: u.toString(),
    ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
    ...extra,
  };
}
