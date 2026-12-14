#!/usr/bin/env bash
# One-time go-live: real PINs, Vercel secrets, first production deploy.
# Already done by Claude: database tables + seed in Supabase, Vercel project
# "wallet-loyalty" (linked to GitHub) and its APP_URL.
# Secrets are typed here (hidden) and go straight to Supabase/Vercel; none is printed.
# Test the prompt checks only:  GO_LIVE_DRY_RUN=1 bash scripts/go-live.sh
# (needs bash 3.2+, works with the stock macOS bash)
set -euo pipefail
export PATH="$HOME/.local/opt/node/bin:$PATH"
cd "$(dirname "$0")/.."

SUPABASE_REF="kwtczsbdxbkcnblaaesz"
VERCEL_SCOPE="vladizaur"
VERCEL_PROJECT="wallet-loyalty"
VC="npx --yes vercel@latest"
DRY="${GO_LIVE_DRY_RUN:-}"

command -v node >/dev/null || { echo "node not found (expected in ~/.local/opt/node/bin)"; exit 1; }
command -v openssl >/dev/null || { echo "openssl not found"; exit 1; }
# If Ctrl-C hits during a hidden prompt, give the terminal its echo back.
[ -t 0 ] && trap 'stty echo 2>/dev/null || true' EXIT

# --- shape checks (they print a reason, never the value) ---------------------
# $1 = expected port; value in $2. Uses the same URL parser as the app.
db_url_problem() {
  CHECK_URL="$2" EXPECT_PORT="$1" REF="$SUPABASE_REF" node -e '
    const s = process.env.CHECK_URL, port = process.env.EXPECT_PORT, ref = process.env.REF;
    const bad = (m) => { console.log(m); process.exit(0); };
    if (!s) bad("it is empty");
    if (/YOUR[-_ ]?PASSWORD/i.test(s)) bad("it still says [YOUR-PASSWORD]: replace that part (brackets too) with the database password");
    if (/\s/.test(s)) bad("it has a space or line break inside");
    if (s.includes("\x27")) bad("it has a single quote in it: reset the database password to letters and digits only");
    if (s.includes("#")) bad("it has a # in it: reset the database password to letters and digits only");
    if (!/^postgres(ql)?:\/\//.test(s)) bad("it must start with postgresql://");
    let u; try { u = new URL(s); } catch { bad("it is not a whole connection string"); }
    if (u.port !== port) bad("it must use port " + port + " (this one uses " + (u.port || "no port") + ")");
    if (!u.password) bad("it has no password in it");
    if (!(u.username + "@" + u.hostname).includes(ref)) bad("it is for another Supabase project (it must contain " + ref + ")");
  '
}

ACCEPTED_PINS=" "
pin_problem() {
  local p="$1" i step
  [[ "$p" =~ ^[0-9]{6,8}$ ]] || { echo "it must be 6 to 8 digits"; return; }
  case "$p" in 111111|222222|333333|444444) echo "it is a dev PIN"; return ;; esac
  [ -z "${p//${p:0:1}/}" ] && { echo "it is one repeated digit"; return; }
  step=$(( ${p:1:1} - ${p:0:1} ))
  if [ "$step" -eq 1 ] || [ "$step" -eq -1 ]; then
    i=2
    while [ "$i" -lt "${#p}" ] && [ $(( ${p:$i:1} - ${p:$((i-1)):1} )) -eq "$step" ]; do i=$((i+1)); done
    [ "$i" -eq "${#p}" ] && { echo "it is a run of digits like 123456"; return; }
  fi
  case "$ACCEPTED_PINS" in *" $p "*) echo "it is the same as an earlier PIN (all four must differ)"; return ;; esac
}

# ask_secret VAR "prompt" checker [checker-arg]
ask_secret() {
  local var="$1" prompt="$2" check="$3" arg="${4:-}" val problem
  while :; do
    if ! read -rsp "$prompt" val; then echo; echo "No input, stopping."; exit 1; fi
    echo
    echo "   got it (${#val} characters)"
    if [ -n "$arg" ]; then problem="$($check "$arg" "$val")"; else problem="$($check "$val")"; fi
    [ -z "$problem" ] && break
    echo "   not right: $problem. Try again."
  done
  printf -v "$var" %s "$val"
}

echo "Open supabase.com > project wallet-loyalty > Connect (top bar)."
echo "If you don't know the database password: Project Settings > Database > Reset password."
echo "Paste each string with the real password in place of [YOUR-PASSWORD]. Typing stays hidden."
echo
ask_secret SESSION_URL "1/6 Session pooler string (port 5432): " db_url_problem 5432
ask_secret POOL_URL    "2/6 Transaction pooler string (port 6543): " db_url_problem 6543
echo
echo "PINs: 6-8 digits, all four different, not 123456 / 111111 style."
ask_secret LULUZ_STAFF_PIN "3/6 lulu.z staff PIN: " pin_problem; ACCEPTED_PINS="$ACCEPTED_PINS$LULUZ_STAFF_PIN "
ask_secret LULUZ_OWNER_PIN "4/6 lulu.z owner PIN: " pin_problem; ACCEPTED_PINS="$ACCEPTED_PINS$LULUZ_OWNER_PIN "
ask_secret SNAQ_STAFF_PIN  "5/6 SNAQ staff PIN: "   pin_problem; ACCEPTED_PINS="$ACCEPTED_PINS$SNAQ_STAFF_PIN "
ask_secret SNAQ_OWNER_PIN  "6/6 SNAQ owner PIN: "   pin_problem
ACCEPTED_PINS=""

if [ -n "$DRY" ]; then
  echo "DRY RUN: all 6 answers passed the checks. Nothing was saved or sent."
  exit 0
fi
export LULUZ_STAFF_PIN LULUZ_OWNER_PIN SNAQ_STAFF_PIN SNAQ_OWNER_PIN

# Kept outside the project, readable only by you, so the live checks can make and remove test data.
( umask 077; printf "DATABASE_URL='%s'\n" "$SESSION_URL" > "$HOME/.wallet-live.env" )
chmod 600 "$HOME/.wallet-live.env"

echo "== Installing packages";  npm ci --silent
echo "== Database check (tables are there already; this only adds what is missing)"
DATABASE_URL="$SESSION_URL" npm run --silent db:migrate
echo "== Real PINs";            DATABASE_URL="$SESSION_URL" npm run --silent db:set-pins
unset LULUZ_STAFF_PIN LULUZ_OWNER_PIN SNAQ_STAFF_PIN SNAQ_OWNER_PIN SESSION_URL

echo "== Vercel sign-in"
if $VC whoami >/dev/null 2>&1; then echo "   already signed in"; else echo "   a browser opens"; $VC login; fi
$VC link --yes --project "$VERCEL_PROJECT" --scope "$VERCEL_SCOPE" >/dev/null
echo "   linked to $VERCEL_SCOPE/$VERCEL_PROJECT"

# set_env NAME  (value on stdin) - replaces an existing production value.
set_env() {
  $VC env rm "$1" production --yes >/dev/null 2>&1 || true
  $VC env add "$1" production >/dev/null
  echo "   $1 saved in Vercel (production)"
}
has_env() { $VC env ls production 2>/dev/null | grep -qw "$1"; }

printf %s "$POOL_URL" | set_env DATABASE_URL
unset POOL_URL
if has_env SESSION_SECRET; then
  echo "   SESSION_SECRET already there, kept (staff stay signed in)"
else
  openssl rand -base64 32 | tr -d '\n' | set_env SESSION_SECRET
fi

APP_URL_SET="https://wallet-loyalty-vladizaur.vercel.app"   # what Claude put in Vercel
echo "== Production deploy (a few minutes)"
DEPLOY_URL="$($VC deploy --prod --yes | tail -n 1)"
PROD_URL="$($VC inspect "$DEPLOY_URL" 2>&1 | grep -oE "https://$VERCEL_PROJECT[a-z0-9-]*\.vercel\.app" \
  | awk '{ print length($0), $0 }' | sort -n | head -n 1 | cut -d' ' -f2 || true)"
[ -n "$PROD_URL" ] || PROD_URL="$APP_URL_SET"

if [ "$PROD_URL" != "$APP_URL_SET" ]; then
  echo "   Vercel gave $PROD_URL, so APP_URL is set to that and the site is deployed once more"
  printf %s "$PROD_URL" | set_env APP_URL
  $VC deploy --prod --yes >/dev/null
fi

CODE="$(curl -s -o /dev/null -w '%{http_code}' "$PROD_URL/" || echo 000)"
echo
echo "Production URL: $PROD_URL   (it answers HTTP $CODE)"
if [ "$CODE" = 401 ] || [ "$CODE" = 403 ]; then
  echo "It asks for a Vercel login (Deployment Protection is on). Tell Claude: protected"
fi
echo "DONE. Tell Claude in the chat: done"
