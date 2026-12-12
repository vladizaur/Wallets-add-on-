import 'server-only';
import QRCode from 'qrcode';
export async function qrSvg(text: string, dark = '#111', light = '#fff'): Promise<string> {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark, light } });
}
