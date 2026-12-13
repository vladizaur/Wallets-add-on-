import type { CardState } from '@/lib/cardState';
import { formatSerial } from '@/lib/serial';
import type { AppleConfig } from './config';
import { designFor, STRIP_W } from './designs';
import { cachedPngSet, pngSet } from './images';
import { manifestFor, signManifest } from './sign';
import { writeZip } from './zip';

export type PassBusiness = {
  slug: string; name: string; latitude: number | string | null; longitude: number | string | null;
  max_distance_m: number | null; nearby_message: string | null;
};
export type PassCustomer = { pass_serial: string; name: string; auth_token: string };
// news: the shop's latest dashboard message (broadcasts), shown on the back with a
// changeMessage, so a new one shows on the lock screen when the pass updates.
export type PassInput = { business: PassBusiness; customer: PassCustomer; state: CardState; appUrl: string; news?: string | null };

export function buildPassJson(cfg: AppleConfig, p: PassInput) {
  const design = designFor(p.business.slug);
  const serial = p.customer.pass_serial;
  const i = {
    businessName: p.business.name, state: p.state, serial, serialLabel: formatSerial(serial),
    customerName: p.customer.name, cardUrl: `${p.appUrl}/c/${serial}`,
  };
  const lat = p.business.latitude == null ? null : Number(p.business.latitude);
  const lon = p.business.longitude == null ? null : Number(p.business.longitude);
  const altText = design.altText ? design.altText(i) : i.serialLabel;
  const pass: Record<string, unknown> = {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    serialNumber: serial,
    organizationName: p.business.name,
    description: design.description,
    ...(design.logoText ? { logoText: design.logoText } : {}),
    backgroundColor: design.colors.background,
    foregroundColor: design.colors.foreground,
    labelColor: design.colors.label,
    webServiceURL: cfg.webServiceURL,
    authenticationToken: p.customer.auth_token,
    sharingProhibited: true,
    barcodes: [{ format: 'PKBarcodeFormatQR', message: serial, messageEncoding: 'iso-8859-1', altText }],
    barcode: { format: 'PKBarcodeFormatQR', message: serial, messageEncoding: 'iso-8859-1', altText },
    storeCard: withNews(design.fields(i), p.news),
  };
  if (lat != null && lon != null && Number.isFinite(lat) && Number.isFinite(lon)) {
    pass.locations = [{ latitude: lat, longitude: lon, relevantText: p.business.nearby_message ?? `${p.business.name} is nearby` }];
    pass.maxDistance = p.business.max_distance_m ?? 100;
  }
  return { pass, design, i };
}

function withNews<T extends { backFields: { key: string }[] }>(f: T, news: string | null | undefined): T {
  if (!news) return f;
  return { ...f, backFields: [{ key: 'news', label: 'NEWS', value: news, changeMessage: '%@' }, ...f.backFields] };
}

/** A signed .pkpass (zip of pass.json, images, manifest.json, signature). */
export function buildPkpass(cfg: AppleConfig, p: PassInput): Buffer {
  const { pass, design, i } = buildPassJson(cfg, p);
  const files = new Map<string, Buffer>();
  files.set('pass.json', Buffer.from(JSON.stringify(pass, null, 2)));
  for (const [n, b] of cachedPngSet(design.id, 'icon', design.iconSvg(), 29)) files.set(n, b);
  for (const [n, b] of cachedPngSet(design.id, 'logo', design.logoSvg(), design.logoWidth ?? 50)) files.set(n, b);
  for (const [n, b] of pngSet('strip', design.stripSvg(i), STRIP_W)) files.set(n, b);
  const manifest = manifestFor(files);
  const signature = signManifest(manifest, {
    certPem: cfg.signerCertPem, keyPem: cfg.signerKeyPem, keyPassphrase: cfg.signerKeyPassphrase, wwdrPem: cfg.wwdrCertPem,
  });
  files.set('manifest.json', manifest);
  files.set('signature', signature);
  return writeZip([...files].map(([name, data]) => ({ name, data })));
}
