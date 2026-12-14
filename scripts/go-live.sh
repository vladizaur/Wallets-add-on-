#!/usr/bin/env bash
# One-time go-live: real PINs, Vercel secrets, first production deploy.
# Already done by Claude: database tables + seed in Supabase, Vercel project
# "wallet-loyalty" (linked to GitHub) and its APP_URL.
# You give one thing: the database password. PINs are made for you (or type your own).
# Secrets go straight to Supabase/Vercel; none is printed.
#
# Test the questions only (saves and sends nothing):
#   GO_LIVE_DRY_RUN=1 bash scripts/go-live.sh
# In a dry run the password is checked only against GO_LIVE_PROBE (host:port list),
# and not at all when that is unset. Works with the stock macOS bash 3.2.
set -euo pipefail
export PATH="$HOME/.local/opt/node/bin:$PATH"
cd "$(dirname "$0")/.."

SUPABASE_REF="kwtczsbdxbkcnblaaesz"
DB_USER="postgres.$SUPABASE_REF"
VERCEL_SCOPE="vladizaur"
VERCEL_PROJECT="wallet-loyalty"
VC="npx --yes vercel@latest"
DRY="${GO_LIVE_DRY_RUN:-}"
if [ -n "$DRY" ]; then PROBE="${GO_LIVE_PROBE:-}"
else PROBE="aws-0-eu-central-1.pooler.supabase.com:5432 aws-1-eu-central-1.pooler.supabase.com:5432"; fi
PIN_FILE="$HOME/Desktop/wallet-PINs.txt"

command -v node >/dev/null || { echo "node not found (expected in ~/.local/opt/node/bin)"; exit 1; }
command -v openssl >/dev/null || { echo "openssl not found"; exit 1; }
# If Ctrl-C hits during a hidden prompt, give the terminal its echo back.
[ -t 0 ] && trap 'stty echo 2>/dev/null || true' EXIT

if [ -z "$DRY" ]; then echo "== Installing packages"; npm ci --silent
elif [ -n "$PROBE" ] && [ ! -d node_modules/pg ]; then npm ci --silent; fi

# --- database password --------------------------------------------------------
# Prints "ok <host>", "auth", "notfound" or "net <reason>". Never the password.
probe_db() {
  DB_PW="$1" DB_USER="$DB_USER" PROBE="$PROBE" node -e '
    const pg = require("pg");
    (async () => {
      let seen = "";
      for (const hp of process.env.PROBE.split(/\s+/).filter(Boolean)) {
        const [host, port] = hp.split(":");
        const local = ["127.0.0.1", "localhost"].includes(host);
        const c = new pg.Client({ host, port: Number(port), user: process.env.DB_USER,
          password: process.env.DB_PW, database: "postgres", connectionTimeoutMillis: 10000,
          ssl: local ? false : { rejectUnauthorized: false } });
        try { await c.connect(); await c.query("select 1"); await c.end(); console.log("ok " + host); return; }
        catch (e) {
          c.end().catch(() => {});
          const m = String(e.message || e);
          if (e.code === "28P01" || /password authentication failed/i.test(m)) { console.log("auth"); return; }
          if (/tenant or user not found/i.test(m)) seen = seen || "notfound";
          else if (!seen) seen = "net " + m.replace(/\s+/g, " ").slice(0, 120);
        }
      }
      console.log(seen || "net no host to try");
    })();
  '
}

# The password goes into the strings URL-encoded (also ! \x27 ( ) *).
db_url() {
  DB_PW="$1" DB_USER="$DB_USER" HOST="$2" PORT="$3" node -e '
    const pw = encodeURIComponent(process.env.DB_PW).replace(/[!\x27()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
    process.stdout.write(`postgresql://${process.env.DB_USER}:${pw}@${process.env.HOST}:${process.env.PORT}/postgres`);
  '
}

RESET_STEPS="In Supabase: Project Settings > Database > Reset database password > Generate, copy it, paste it here."
echo "1/2 The database password."
echo "    To get one: $RESET_STEPS"
echo "    (Making a new one is fine: nothing else uses it yet.) Typing stays hidden."
POOL_HOST=""
while :; do
  if ! read -rsp "    Database password: " DB_PW; then echo; echo "No input, stopping."; exit 1; fi
  echo
  echo "    got it (${#DB_PW} characters)"
  if [ -z "$DB_PW" ]; then echo "    That was empty. $RESET_STEPS"; continue; fi
  if [ -z "$PROBE" ]; then echo "    (dry run: password not checked)"; POOL_HOST="aws-0-eu-central-1.pooler.supabase.com"; break; fi
  echo "    checking it with Supabase..."
  R="$(probe_db "$DB_PW" || echo "net checker crashed")"
  case "$R" in
    "ok "*) POOL_HOST="${R#ok }"; echo "    password works"; break ;;
    auth) echo "    Password not accepted. $RESET_STEPS" ;;
    notfound) echo "    Supabase did not find the project. Open supabase.com: if wallet-loyalty says Paused, press Restore, wait 2 minutes, then paste the password again." ;;
    *) echo "    Could not reach Supabase (${R#net }). Check the internet connection, then paste the password again." ;;
  esac
done
SESSION_URL="$(db_url "$DB_PW" "$POOL_HOST" 5432)"
POOL_URL="$(db_url "$DB_PW" "$POOL_HOST" 6543)"
unset DB_PW

# --- PINs ---------------------------------------------------------------------
pin_problem() {   # set-pins' rules; $2 = PINs already taken, space separated
  local p="$1" taken="${2:-}" i step
  [[ "$p" =~ ^[0-9]{6,8}$ ]] || { echo "it must be 6 to 8 digits"; return; }
  case "$p" in 111111|222222|333333|444444) echo "it is a dev PIN"; return ;; esac
  [ -z "${p//${p:0:1}/}" ] && { echo "it is one repeated digit"; return; }
  step=$(( ${p:1:1} - ${p:0:1} ))
  if [ "$step" -eq 1 ] || [ "$step" -eq -1 ]; then
    i=2
    while [ "$i" -lt "${#p}" ] && [ $(( ${p:$i:1} - ${p:$((i-1)):1} )) -eq "$step" ]; do i=$((i+1)); done
    [ "$i" -eq "${#p}" ] && { echo "it is a run of digits like 123456"; return; }
  fi
  case " $taken " in *" $p "*) echo "it is the same as an earlier PIN (all four must differ)"; return ;; esac
}

make_pin() {      # a random 6-digit PIN (first digit 1-9) that passes pin_problem
  local taken="$1" n p
  while :; do
    n="$(od -An -N4 -tu4 /dev/urandom | tr -d ' \n')"
    p="$(( n % 9 + 1 ))$(printf %05d $(( (n / 9) % 100000 )))"
    [ -z "$(pin_problem "$p" "$taken")" ] && { echo "$p"; return; }
  done
}

ask_pin() {       # ask_pin VAR "prompt" taken
  local var="$1" prompt="$2" taken="$3" val problem
  while :; do
    if ! read -rsp "$prompt" val; then echo; echo "No input, stopping."; exit 1; fi
    echo
    echo "    got it (${#val} characters)"
    problem="$(pin_problem "$val" "$taken")"
    [ -z "$problem" ] && break
    echo "    not right: $problem. Try again."
  done
  printf -v "$var" %s "$val"
}

echo
echo "2/2 PINs for the staff scanner and the owner dashboard (4 in all)."
if ! read -rp "    Press Enter and I make them for you (saved to Desktop/wallet-PINs.txt), or type own: " PIN_CHOICE; then
  echo; echo "No input, stopping."; exit 1
fi
MADE_PINS=""
case "$(printf %s "$PIN_CHOICE" | tr '[:upper:]' '[:lower:]')" in
  own|o)
    echo "    6-8 digits each, all four different, not 123456 / 111111 style. Typing stays hidden."
    ask_pin LULUZ_STAFF_PIN "    lulu.z staff PIN: "   ""
    ask_pin LULUZ_OWNER_PIN "    lulu.z owner PIN: "   "$LULUZ_STAFF_PIN"
    ask_pin SNAQ_STAFF_PIN  "    SNAQ Bar staff PIN: " "$LULUZ_STAFF_PIN $LULUZ_OWNER_PIN"
    ask_pin SNAQ_OWNER_PIN  "    SNAQ Bar owner PIN: " "$LULUZ_STAFF_PIN $LULUZ_OWNER_PIN $SNAQ_STAFF_PIN" ;;
  *)
    MADE_PINS=1
    LULUZ_STAFF_PIN="$(make_pin "")"
    LULUZ_OWNER_PIN="$(make_pin "$LULUZ_STAFF_PIN")"
    SNAQ_STAFF_PIN="$(make_pin "$LULUZ_STAFF_PIN $LULUZ_OWNER_PIN")"
    SNAQ_OWNER_PIN="$(make_pin "$LULUZ_STAFF_PIN $LULUZ_OWNER_PIN $SNAQ_STAFF_PIN")"
    echo "    4 PINs made (not shown here; they go to Desktop/wallet-PINs.txt)" ;;
esac

if [ -n "$DRY" ]; then
  echo "DRY RUN: the answers passed the checks. Nothing was saved or sent."
  exit 0
fi
export LULUZ_STAFF_PIN LULUZ_OWNER_PIN SNAQ_STAFF_PIN SNAQ_OWNER_PIN

# Kept outside the project, readable only by you, so the live checks can make and remove test data.
( umask 077; printf "DATABASE_URL='%s'\n" "$SESSION_URL" > "$HOME/.wallet-live.env" )
chmod 600 "$HOME/.wallet-live.env"

if [ -n "$MADE_PINS" ]; then   # written first as .new, kept only once the PINs are really set
  ( umask 077; cat > "$PIN_FILE.new" <<EOF
Wallet loyalty PINs, made $(date '+%Y-%m-%d %H:%M'). Keep this file private.

lulu.z    staff  (scanner)               $LULUZ_STAFF_PIN
lulu.z    owner  (dashboard + scanner)   $LULUZ_OWNER_PIN
SNAQ Bar  staff  (scanner)               $SNAQ_STAFF_PIN
SNAQ Bar  owner  (dashboard + scanner)   $SNAQ_OWNER_PIN
EOF
  )
fi

echo "== Database check (tables are there already; this only adds what is missing)"
DATABASE_URL="$SESSION_URL" npm run --silent db:migrate
echo "== Real PINs";            DATABASE_URL="$SESSION_URL" npm run --silent db:set-pins
unset LULUZ_STAFF_PIN LULUZ_OWNER_PIN SNAQ_STAFF_PIN SNAQ_OWNER_PIN SESSION_URL
if [ -n "$MADE_PINS" ]; then
  mv -f "$PIN_FILE.new" "$PIN_FILE"; chmod 600 "$PIN_FILE"
  echo "   PINs saved to Desktop/wallet-PINs.txt (only you can open it)"
fi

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
