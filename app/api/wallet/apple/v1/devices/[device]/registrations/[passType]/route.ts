// Apple pass web service: which of this device's passes changed since a tag.
import { configOr503, updatedSerials } from '@/lib/wallet/apple/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request, { params }: { params: Promise<{ device: string; passType: string }> }) {
  const { device, passType } = await params;
  const cfg = configOr503(passType);
  if (cfg instanceof Response) return cfg;
  const since = new URL(req.url).searchParams.get('passesUpdatedSince');
  const rows = await updatedSerials(device, passType, since);
  if (rows.length === 0) return new Response(null, { status: 204 });
  const lastUpdated = rows.reduce((m, r) => (BigInt(r.tag) > BigInt(m) ? r.tag : m), rows[0].tag);
  return Response.json({ serialNumbers: rows.map((r) => r.serial), lastUpdated });
}
