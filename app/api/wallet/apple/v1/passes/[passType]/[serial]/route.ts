// Apple pass web service: the latest version of a pass.
import { applePassToken, configOr503, passAuth, pkpassForSerial } from '@/lib/wallet/apple/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request, { params }: { params: Promise<{ passType: string; serial: string }> }) {
  const { passType, serial } = await params;
  const cfg = configOr503(passType);
  if (cfg instanceof Response) return cfg;
  const auth = await passAuth(serial, applePassToken(req));
  if (!auth) return new Response(null, { status: 401 });
  const updated = new Date(auth.updated_at);
  updated.setMilliseconds(0);
  const ims = req.headers.get('if-modified-since');
  // HTTP dates have 1 s steps: a second change inside the same second as the Last-Modified
  // the phone holds must still be served, so 304 only when the pass is strictly older.
  if (ims && !Number.isNaN(Date.parse(ims)) && updated.getTime() < Date.parse(ims)) {
    return new Response(null, { status: 304, headers: { 'last-modified': updated.toUTCString() } });
  }
  const data = await pkpassForSerial(cfg, serial);
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { 'content-type': 'application/vnd.apple.pkpass', 'last-modified': updated.toUTCString(), 'cache-control': 'no-store' },
  });
}
