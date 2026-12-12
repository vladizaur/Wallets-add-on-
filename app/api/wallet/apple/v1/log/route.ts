// Apple pass web service: devices report errors here.
import { writeDeviceLog } from '@/lib/wallet/apple/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const logs: unknown[] = Array.isArray(body?.logs) ? body.logs : [];
    if (logs.length) {
      console.warn('[apple wallet device log]', logs.slice(0, 5));
      await writeDeviceLog(logs.map(String));
    }
  } catch { /* ignore bad bodies */ }
  return new Response(null, { status: 200 });
}
