// Apple Wallet settings, read only from env vars (see .env.example).
// PEM values may be given as raw PEM, PEM with literal "\n", or base64 of the PEM.

export type AppleConfig = {
  passTypeId: string;
  teamId: string;
  organizationName: string;
  signerCertPem: string;
  signerKeyPem: string;
  signerKeyPassphrase?: string;
  wwdrCertPem: string;
  webServiceURL: string;
  apnsHost: string;
  apnsCaPem?: string; // test only: trust a local mock APNs
};

export function readPem(value: string | undefined): string | undefined {
  if (!value) return undefined;
  let v = value.trim();
  if (!v.includes('-----BEGIN')) {
    try { v = Buffer.from(v, 'base64').toString('utf8').trim(); } catch { return undefined; }
  }
  v = v.replace(/\\n/g, '\n');
  return v.includes('-----BEGIN') ? v : undefined;
}

export function appleConfig(): AppleConfig | null {
  const e = process.env;
  const passTypeId = e.APPLE_PASS_TYPE_ID;
  const teamId = e.APPLE_TEAM_ID;
  const signerCertPem = readPem(e.APPLE_SIGNER_CERT_PEM);
  const signerKeyPem = readPem(e.APPLE_SIGNER_KEY_PEM);
  const wwdrCertPem = readPem(e.APPLE_WWDR_CERT_PEM);
  const appUrl = (e.APP_URL || '').replace(/\/$/, '');
  if (!passTypeId || !teamId || !signerCertPem || !signerKeyPem || !wwdrCertPem || !appUrl) return null;
  return {
    passTypeId,
    teamId,
    organizationName: e.APPLE_ORGANIZATION_NAME || 'Wallet Loyalty',
    signerCertPem,
    signerKeyPem,
    signerKeyPassphrase: e.APPLE_SIGNER_KEY_PASSPHRASE || undefined,
    wwdrCertPem,
    webServiceURL: `${appUrl}/api/wallet/apple`,
    apnsHost: (e.APPLE_APNS_HOST || 'https://api.push.apple.com').replace(/\/$/, ''),
    apnsCaPem: readPem(e.APPLE_APNS_CA_PEM),
  };
}

export function appleConfigured(): boolean {
  return appleConfig() !== null;
}
