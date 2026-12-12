# Deploy: Vercel + Supabase

How to put the stamp-card app live, then prove it with the golden checks
against the live URL. Nothing here creates a cloud project for you; you do
these steps by hand (or the main chat does them).

Order: **1 Supabase → 2 migrate → 3 PINs → 4 Vercel env → 5 deploy → 6 golden.**

---

## 1. Supabase project

1. Create a project (region close to Bucharest, e.g. `eu-central-1` Frankfurt).
2. Project Settings → Database → Connection string. You need two strings:
   - **Session / direct** (port `5432`): used only by the migrate and PIN scripts
     from your machine.
   - **Transaction pooler** (port `6543`, user `postgres.<project-ref>`): this is
     the app's `DATABASE_URL` on Vercel. The app only uses `set local` inside
     transactions and no named prepared statements, so transaction pooling is safe.
3. Optional, stricter TLS: download the Supabase CA certificate (Database settings →
   SSL) and put it in `DATABASE_CA_CERT`. Without it the connection is still TLS,
   but the server certificate is not checked.

`sslmode=...` in the URL is ignored (stripped); TLS is chosen by host:
`localhost`/`127.0.0.1` connect plainly, every other host uses TLS.

## 2. Apply the migrations (from your machine)

```bash
DATABASE_URL='postgres://postgres:<db-password>@db.<project-ref>.supabase.co:5432/postgres' npm run db:migrate
```

- Applies `supabase/migrations/0001…0004` in order, each once (tracked in
  `_migrations`), then `supabase/seed.sql` (the two shops and their
  products, no people, no PINs). Safe to run again.
- Creates the `wallet_app` role (no login) and grants it to the connecting user;
  the app switches to it per request so row-level security keeps the shops apart.
- `npm run db:migrate:dev` (dev staff with known test PINs) refuses any
  non-localhost database. Never use it on Supabase.

Proven from zero on an empty Postgres 17: 0001–0004 applied, then `seed ok`.

## 3. Set the real staff and owner PINs (from your machine)

PINs come from env only, are never printed, and are stored hashed.

```bash
DATABASE_URL='<same session URL as step 2>' \
LULUZ_STAFF_PIN=… LULUZ_OWNER_PIN=… \
SNAQ_STAFF_PIN=…  SNAQ_OWNER_PIN=… \
npm run db:set-pins
```

- Each PIN: 6–8 digits; one repeated digit, a run like `123456`, or a dev PIN is refused.
- Writes one "Staff" and one "Owner" row per shop (bcrypt hash only) and turns
  off the dev staff/owner rows. Run it again any time to change (rotate) PINs.
- Every var is optional (at least one needed); a shop or role you leave out is left as it is.
- Tip: put the PINs in a file outside the repo and `set -a; . ~/pins.env; set +a`
  first, so they do not land in shell history.

## 4. Vercel environment variables

Project → Settings → Environment Variables, scope **Production** (and Preview if
you use it). PEM values: base64 of the whole PEM file on one line
(`base64 -i cert.pem | tr -d '\n'`), or raw PEM, or PEM with literal `\n`.

### Core (required)

| Var | Value |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** string, port `6543` |
| `SESSION_SECRET` | random, at least 16 chars (`openssl rand -base64 32`); signs staff/owner cookies |
| `APP_URL` | public base URL, no trailing slash, e.g. `https://<project>.vercel.app` or the custom domain. Apple's `webServiceURL` is built from it; changing it later breaks passes already on phones |

### Core (optional)

| Var | Value |
|---|---|
| `DATABASE_CA_CERT` | Supabase CA as raw PEM or PEM with literal `\n` (not base64): verify the DB server certificate |
| `PG_POOL_MAX` | connections per serverless instance, default `5`. Keep small with the pooler |
| `WALLET_NOTIFY_LOG` | `1` logs every card change to Vercel logs (debugging) |

### Apple Wallet (all required for Apple; if any is missing, the Apple button is hidden)

| Var | Value |
|---|---|
| `APPLE_PASS_TYPE_ID` | e.g. `pass.ro.<you>.loyalty` |
| `APPLE_TEAM_ID` | 10-char team id |
| `APPLE_SIGNER_CERT_PEM` | Pass Type ID certificate (PEM, base64) |
| `APPLE_SIGNER_KEY_PEM` | its private key (PEM, base64) |
| `APPLE_SIGNER_KEY_PASSPHRASE` | only if the key is encrypted |
| `APPLE_WWDR_CERT_PEM` | Apple WWDR intermediate (G4) PEM, base64 |
| `APPLE_ORGANIZATION_NAME` | name shown on the pass, optional |
| `APPLE_APNS_HOST` | leave **empty** (defaults to `https://api.push.apple.com`) |
| `APPLE_APNS_CA_PEM` | leave **empty** (test only) |

### Google Wallet (both required for Google; if missing, the Google button is hidden)

| Var | Value |
|---|---|
| `GOOGLE_WALLET_ISSUER_ID` | issuer id from the Google Pay & Wallet console |
| `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` | the service account key JSON, raw or base64 |
| `GOOGLE_WALLET_API_BASE` | leave **empty** (test only) |

### Not on Vercel

`LULUZ_STAFF_PIN`, `LULUZ_OWNER_PIN`, `SNAQ_STAFF_PIN`, `SNAQ_OWNER_PIN` are read
only by `npm run db:set-pins` on your machine. `LOCAL_PG_PORT`,
`APPLE_TEST_CERTS_DIR`, `APPLE_MOCK_APNS_PORT`, `GOLDEN_MODE` are local/test only.

## 5. Deploy

- Framework preset: Next.js. Build `npm run build`, no output override.
- `vercel.json` pins functions to `fra1` (Frankfurt), next to the Supabase region.
  Change it if your database lives elsewhere.
- Rate limits and PIN lockouts are stored in Postgres (`rate_hits`), so they hold
  across serverless instances. Client IP = first `x-forwarded-for` entry (Vercel
  sets it).

Limits: sign-ups 20/min per IP; staff PIN and owner PIN 8 tries per 5 min per
shop per IP; 40 wrong PINs per 15 min per shop locks that shop's PIN login.

## 6. Golden checks against the live URL

The golden scripts talk to the live app over HTTP **and** to its database (to
make and remove their own test data), so they need the production env.

```bash
vercel env pull .env.production.local --environment=production
set -a; . ./.env.production.local; set +a
DATABASE_URL='<session URL from step 2>' npm run golden -- https://<your-url>
rm .env.production.local
```

Real env vars win over `.env.local`, so the exported production values are used.
Use the session string (5432) for the scripts; the pooler also works.

What runs: G2–G8 (`run.ts`, `apple-golden.ts`) and G11 (`dashboard.ts`).
Any non-localhost URL runs in **live mode** (`GOLDEN_MODE=live|mock` forces one):

- No mocks are started. Google calls go to the real Wallet API; Apple pushes go
  to real APNs.
- Apple: the pass signature is checked against your real WWDR certificate. Test
  devices have fake push tokens, so the expected APNs answer is
  **400 BadDeviceToken** (the device is then dropped and re-registers).
  `403` means a bad certificate/topic; status `0` means APNs was not reachable.
  The 410 "device gone" check is mock-only and is skipped.
- Google: test loyalty objects cannot be deleted through the API; they are set to
  **EXPIRED** at the end and stay hidden from customers.
- Dashboard G11: the "message to all cards" real send is **skipped** on a live URL,
  so real customers never get a test message. Login, stats, refusals and logout
  still run.
- Every test customer, staff row, broadcast and rate-limit counter it made is
  removed; the script prints `left behind: {… 0 …}`.
- Wait **5 minutes** between two live runs from the same IP (PIN limit 8 per
  5 min; local runs clear their own counters, live runs do not touch live ones).

Exit code `0` and every line `PASS` = launch-ready.

Local equivalent (mocks, used for development):

```bash
npm run db:start            # embedded Postgres
npm run db:migrate:dev
npx next dev -p 3010        # in another terminal (APP_URL=http://localhost:3010)
npm run golden -- http://localhost:3010
```
