// Apple pass web service: register / unregister a device for a pass.
import { applePassToken, configOr503, register, unregister } from '@/lib/wallet/apple/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type P = { params: Promise<{ device: string; passType: string; serial: string }> };

export async function POST(req: Request, { params }: P) {
  const { device, passType, serial } = await params;
  const cfg = configOr503(passType);
  if (cfg instanceof Response) return cfg;
  let pushToken = '';
  try { pushToken = String((await req.json())?.pushToken ?? ''); } catch { /* bad body */ }
  if (!pushToken || pushToken.length > 256 || device.length > 128) return new Response(null, { status: 400 });
  const status = await register(device, pushToken, passType, serial, applePassToken(req));
  return new Response(null, { status });
}

export async function DELETE(req: Request, { params }: P) {
  const { device, passType, serial } = await params;
  const cfg = configOr503(passType);
  if (cfg instanceof Response) return cfg;
  const status = await unregister(device, passType, serial, applePassToken(req));
  return new Response(null, { status });
}
