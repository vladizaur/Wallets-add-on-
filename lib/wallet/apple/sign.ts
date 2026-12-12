import crypto from 'node:crypto';
import forge from 'node-forge';

export function manifestFor(files: Map<string, Buffer>): Buffer {
  const m: Record<string, string> = {};
  for (const [name, data] of files) m[name] = crypto.createHash('sha1').update(data).digest('hex');
  return Buffer.from(JSON.stringify(m, null, 2));
}

/**
 * Detached PKCS#7 (DER) signature of manifest.json, as Apple Wallet wants:
 * signed by the Pass Type ID certificate, with the WWDR intermediate included
 * and a signing time.
 */
export function signManifest(manifest: Buffer, opts: { certPem: string; keyPem: string; keyPassphrase?: string; wwdrPem: string }): Buffer {
  const cert = forge.pki.certificateFromPem(opts.certPem);
  const key = opts.keyPassphrase
    ? forge.pki.decryptRsaPrivateKey(opts.keyPem, opts.keyPassphrase)
    : forge.pki.privateKeyFromPem(opts.keyPem);
  if (!key) throw new Error('Apple signer key could not be read (wrong passphrase?)');
  const wwdr = forge.pki.certificateFromPem(opts.wwdrPem);

  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(manifest.toString('binary'));
  p7.addCertificate(cert);
  p7.addCertificate(wwdr);
  p7.addSigner({
    key,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      // forge's types say string, but it takes a Date
      { type: forge.pki.oids.signingTime, value: new Date() as unknown as string },
    ],
  });
  p7.sign({ detached: true });
  return Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), 'binary');
}
