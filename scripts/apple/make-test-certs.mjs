// Makes a THROWAWAY test PKI for the Apple Wallet path, so signing and APNs push can be
// proven locally before the real Apple certificate exists. Nothing here is trusted by
// Apple or any iPhone. Output goes to .apple-test-certs/ (gitignored) and a marked block
// in .env.local (gitignored). Never commit either.
//
//   npm run apple:test-certs            (APPLE_MOCK_APNS_PORT defaults to 54440)
//
// Makes: a root CA "NOT APPLE Test Root", a "Test WWDR" intermediate, a signer cert
// "Pass Type ID: pass.test.wallet.loyalty" (team TESTTEAM01), and a localhost server
// cert for the mock APNs in scripts/golden/apple-golden.ts.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..', '..');
const dir = path.join(root, '.apple-test-certs');
const envFile = path.join(root, '.env.local');
const PASS_TYPE_ID = 'pass.test.wallet.loyalty';
const TEAM_ID = 'TESTTEAM01';
const MOCK_PORT = process.env.APPLE_MOCK_APNS_PORT || '54440';

fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const f = (n) => path.join(dir, n);
const ssl = (...args) => execFileSync('openssl', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });

fs.writeFileSync(f('ext.cnf'), `
[ req ]
distinguished_name = dn
[ dn ]
[ ca_ext ]
basicConstraints = critical, CA:true
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
[ signer_ext ]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = clientAuth
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
[ server_ext ]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost, IP:127.0.0.1
`);

function key(name) { ssl('genrsa', '-out', f(`${name}.key`), '2048'); }
function csr(name, subj) { ssl('req', '-new', '-key', f(`${name}.key`), '-subj', subj, '-out', f(`${name}.csr`), '-config', f('ext.cnf')); }
function issue(name, ca, ext) {
  ssl('x509', '-req', '-in', f(`${name}.csr`), '-CA', f(`${ca}.pem`), '-CAkey', f(`${ca}.key`), '-set_serial', String(Date.now()),
    '-days', '30', '-sha256', '-extfile', f('ext.cnf'), '-extensions', ext, '-out', f(`${name}.pem`));
}

key('root');
ssl('req', '-x509', '-new', '-key', f('root.key'), '-subj', '/CN=NOT APPLE Test Root/O=Wallet Loyalty TEST ONLY', '-days', '30', '-sha256',
  '-config', f('ext.cnf'), '-extensions', 'ca_ext', '-out', f('root.pem'));
key('wwdr'); csr('wwdr', '/CN=NOT APPLE Test WWDR/OU=G4/O=Wallet Loyalty TEST ONLY'); issue('wwdr', 'root', 'ca_ext');
key('signer'); csr('signer', `/UID=${PASS_TYPE_ID}/CN=Pass Type ID: ${PASS_TYPE_ID}/OU=${TEAM_ID}/O=Wallet Loyalty TEST ONLY`); issue('signer', 'wwdr', 'signer_ext');
key('server'); csr('server', '/CN=localhost/O=Mock APNs TEST ONLY'); issue('server', 'root', 'server_ext');
for (const n of fs.readdirSync(dir)) if (n.endsWith('.csr') || n.endsWith('.srl')) fs.rmSync(f(n));
for (const n of fs.readdirSync(dir)) fs.chmodSync(f(n), 0o600);

const b64 = (n) => fs.readFileSync(f(n)).toString('base64');
const BEGIN = '# >>> apple test certs (throwaway, made by scripts/apple/make-test-certs.mjs)';
const END = '# <<< apple test certs';
const block = [
  BEGIN,
  `APPLE_PASS_TYPE_ID=${PASS_TYPE_ID}`,
  `APPLE_TEAM_ID=${TEAM_ID}`,
  `APPLE_SIGNER_CERT_PEM=${b64('signer.pem')}`,
  `APPLE_SIGNER_KEY_PEM=${b64('signer.key')}`,
  `APPLE_WWDR_CERT_PEM=${b64('wwdr.pem')}`,
  `APPLE_APNS_HOST=https://localhost:${MOCK_PORT}`,
  `APPLE_APNS_CA_PEM=${b64('root.pem')}`,
  `APPLE_TEST_CERTS_DIR=${dir}`,
  `APPLE_MOCK_APNS_PORT=${MOCK_PORT}`,
  END,
].join('\n');
let env = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
const re = new RegExp(`${BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END}\\n?`);
env = re.test(env) ? env.replace(re, block + '\n') : `${env.replace(/\n*$/, '\n')}${block}\n`;
fs.writeFileSync(envFile, env, { mode: 0o600 });

const subject = ssl('x509', '-in', f('signer.pem'), '-noout', '-subject').toString().trim();
console.log(`test PKI written to ${path.relative(root, dir)}/ (gitignored); .env.local Apple block updated`);
console.log(`signer ${subject}`);
console.log('These certificates are NOT from Apple: a real iPhone will refuse passes signed with them.');
