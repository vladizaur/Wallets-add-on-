import 'server-only';
import { withBusiness, withPublic } from '@/lib/db';
import { getCardState } from '@/lib/cardState';
import { appleConfig, type AppleConfig } from './config';
import { buildPkpass } from './pass';

/** "Authorization: ApplePass <token>" -> token */
export function applePassToken(req: Request): string | null {
  const h = req.headers.get('authorization') ?? '';
  const m = h.match(/^ApplePass\s+(\S+)$/i);
  return m ? m[1] : null;
}

function appUrl() {
  return (process.env.APP_URL || '').replace(/\/$/, '');
}

/** Builds the current signed pass for a serial (null if unknown). */
export async function pkpassForSerial(cfg: AppleConfig, serial: string): Promise<Buffer | null> {
  const businessId: string | null = await withPublic(async (db) =>
    (await db.query('select business_for_serial($1) as id', [serial])).rows[0]?.id ?? null);
  if (!businessId) return null;
  const input = await withBusiness(businessId, async (db) => {
    const customer = (await db.query('select id, name, pass_serial, auth_token from customers where pass_serial = $1', [serial])).rows[0];
    if (!customer) return null;
    const business = (await db.query(
      'select slug, name, latitude, longitude, max_distance_m, nearby_message from businesses where id = $1', [businessId])).rows[0];
    const state = await getCardState(db, customer.id);
    // Latest dashboard message sent after this customer joined (see apple_pass_updated_at).
    const news: string | null = (await db.query(
      `select b.message from broadcasts b join customers c on c.business_id = b.business_id
       where c.id = $1 and b.created_at > c.created_at order by b.created_at desc limit 1`, [customer.id])).rows[0]?.message ?? null;
    return { customer, business, state, news };
  });
  if (!input) return null;
  return buildPkpass(cfg, { ...input, appUrl: appUrl() });
}

export async function passAuth(serial: string, token: string | null) {
  if (!token) return null;
  return withPublic(async (db) => (await db.query('select * from apple_pass_auth($1, $2)', [serial, token])).rows[0] ?? null) as
    Promise<{ business_id: string; customer_id: string; updated_at: Date } | null>;
}

export async function register(device: string, pushToken: string, passType: string, serial: string, token: string | null): Promise<number> {
  if (!token) return 401;
  return withPublic(async (db) =>
    (await db.query('select apple_register($1, $2, $3, $4, $5) as s', [device, pushToken, passType, serial, token])).rows[0].s);
}

export async function unregister(device: string, passType: string, serial: string, token: string | null): Promise<number> {
  if (!token) return 401;
  return withPublic(async (db) =>
    (await db.query('select apple_unregister($1, $2, $3, $4) as s', [device, passType, serial, token])).rows[0].s);
}

/** Tags are microseconds since epoch, as text; compared exactly as bigints in SQL. */
export async function updatedSerials(device: string, passType: string, sinceTag: string | null) {
  const since = sinceTag && /^\d{1,18}$/.test(sinceTag) ? sinceTag : null;
  return withPublic(async (db) => {
    const { rows } = await db.query(
      `select serial, tag::text from (
         select serial, (extract(epoch from updated_at) * 1000000)::bigint as tag
         from apple_updated_serials($1, $2, null)) u
       where $3::bigint is null or tag > $3::bigint`,
      [device, passType, since],
    );
    return rows as { serial: string; tag: string }[];
  });
}

export async function writeDeviceLog(messages: string[]) {
  await withPublic(async (db) => { await db.query('select apple_write_log($1)', [messages.map(String)]); });
}

export function configOr503(passType?: string): AppleConfig | Response {
  const cfg = appleConfig();
  if (!cfg) return new Response('Apple Wallet is not configured', { status: 503 });
  if (passType !== undefined && passType !== cfg.passTypeId) return new Response('Unknown pass type', { status: 404 });
  return cfg;
}
