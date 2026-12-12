#!/usr/bin/env bash
# One-time go-live: database setup, real PINs, Vercel project, first deploy.
# Secrets are typed here (hidden) and go straight to Supabase/Vercel; nothing is printed.
set -euo pipefail
export PATH="$HOME/.local/opt/node/bin:$PATH"
cd "$(dirname "$0")/.."
VC="npx --yes vercel@latest"

echo "Open Supabase > project wallet-loyalty > Connect (or Project Settings > Database)."
echo "Reset the database password if you don't know it, then copy two connection strings."
read -rsp "1/6 Session connection string (port 5432): " SESSION_URL; echo
read -rsp "2/6 Transaction pooler connection string (port 6543): " POOL_URL; echo
read -rsp "3/6 Luluz staff PIN (6-8 digits): " LULUZ_STAFF_PIN; echo
read -rsp "4/6 Luluz owner PIN (6-8 digits): " LULUZ_OWNER_PIN; echo
read -rsp "5/6 SNAQ staff PIN (6-8 digits): " SNAQ_STAFF_PIN; echo
read -rsp "6/6 SNAQ owner PIN (6-8 digits): " SNAQ_OWNER_PIN; echo
export LULUZ_STAFF_PIN LULUZ_OWNER_PIN SNAQ_STAFF_PIN SNAQ_OWNER_PIN

# Kept outside the project, readable only by you, so the live checks can make and remove test data.
( umask 077; printf "DATABASE_URL='%s'\n" "$SESSION_URL" > "$HOME/.wallet-live.env" )

echo "== Installing packages"; npm ci --silent
echo "== Database tables";       DATABASE_URL="$SESSION_URL" npm run --silent db:migrate
echo "== Real PINs";             DATABASE_URL="$SESSION_URL" npm run --silent db:set-pins
unset LULUZ_STAFF_PIN LULUZ_OWNER_PIN SNAQ_STAFF_PIN SNAQ_OWNER_PIN

echo "== Vercel sign-in (a browser opens)"; $VC login
$VC project add wallet-loyalty >/dev/null 2>&1 || true
$VC link --yes --project wallet-loyalty
printf %s "$POOL_URL" | $VC env add DATABASE_URL production >/dev/null
openssl rand -base64 32 | tr -d '\n' | $VC env add SESSION_SECRET production >/dev/null
unset SESSION_URL POOL_URL
echo "== First deploy"; $VC deploy --prod --yes
echo "DONE. Tell Claude in the chat: done"
