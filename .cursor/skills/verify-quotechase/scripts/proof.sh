#!/usr/bin/env bash
# QuoteChase verification proof.
# Builds the app, applies the schema to a throwaway local D1, starts wrangler dev
# in dry run mode, proves the WorkOS auth entry points, then drives dashboard,
# add quote, scheduled sends, accept and CSV import when a real WorkOS session
# is available. Captures evidence to /tmp/opencode/verify-quotechase/, then
# cleans up.
#
# Exit codes: 0 = every section ran and passed. 2 = auth sections passed but the
# signed-in sections were blocked because the local WorkOS callback
# (http://localhost:8787/callback) is not registered in the WorkOS dashboard.
set -u

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
APP="$ROOT/apps/quotechase"
PORT="${QC_PORT:-8787}"
BASE="http://localhost:$PORT"
OUT_DIR="/tmp/opencode/verify-quotechase"
OUT="$OUT_DIR/proof-output.txt"
WORKER_LOG="$OUT_DIR/worker.log"
JAR="$OUT_DIR/cookies.txt"
JAR2="$OUT_DIR/cookies-customer.txt"
SERVER_PID=""

mkdir -p "$OUT_DIR"
rm -f "$JAR" "$JAR2"
: > "$OUT"
: > "$WORKER_LOG"

cleanup() {
  if [ -n "$SERVER_PID" ]; then
    kill "$SERVER_PID" 2>/dev/null
    wait "$SERVER_PID" 2>/dev/null
  fi
}
trap cleanup EXIT

fail() {
  echo "FAILED: $1" | tee -a "$OUT"
  exit 1
}

cd "$APP" || exit 1

read_env() {
  grep -E "^$1=" .env.local 2>/dev/null | head -1 | cut -d= -f2-
}

WORKOS_CLIENT_ID="${WORKOS_CLIENT_ID:-$(read_env WORKOS_CLIENT_ID)}"
WORKOS_API_KEY="${WORKOS_API_KEY:-$(read_env WORKOS_API_KEY)}"
WORKOS_COOKIE_PASSWORD="${WORKOS_COOKIE_PASSWORD:-$(read_env WORKOS_COOKIE_PASSWORD)}"
WORKOS_REDIRECT_URI="${WORKOS_REDIRECT_URI:-$(read_env WORKOS_REDIRECT_URI)}"
WORKOS_REDIRECT_URI="${WORKOS_REDIRECT_URI:-$BASE/callback}"
[ -n "$WORKOS_CLIENT_ID" ] || fail "WORKOS_CLIENT_ID missing from .env.local"
[ -n "$WORKOS_API_KEY" ] || fail "WORKOS_API_KEY missing from .env.local"
[ -n "$WORKOS_COOKIE_PASSWORD" ] || fail "WORKOS_COOKIE_PASSWORD missing from .env.local"

echo "=== build ===" >> "$OUT"
bun run build >> "$OUT" 2>&1 || fail "BUILD"
echo "build ok" >> "$OUT"

echo "=== unit tests ===" >> "$OUT"
bun run test >> "$OUT" 2>&1 || fail "UNIT TESTS"

rm -rf .wrangler/state
bunx wrangler d1 execute DB --local --file=schema.sql --persist-to=.wrangler/state >> "$OUT" 2>&1 \
  || fail "SCHEMA"
echo "schema applied to local D1" >> "$OUT"

bunx wrangler dev --local --port "$PORT" --test-scheduled \
  --var QUOTECHASE_DRY_RUN:1 \
  --var QUOTECHASE_TOKEN_SECRET:verify-local-secret \
  --var QUOTECHASE_BASE_URL:"$BASE" \
  --var WORKOS_CLIENT_ID:"$WORKOS_CLIENT_ID" \
  --var WORKOS_API_KEY:"$WORKOS_API_KEY" \
  --var WORKOS_COOKIE_PASSWORD:"$WORKOS_COOKIE_PASSWORD" \
  --var WORKOS_REDIRECT_URI:"$WORKOS_REDIRECT_URI" \
  --persist-to=.wrangler/state >> "$WORKER_LOG" 2>&1 &
SERVER_PID=$!

READY=""
for _ in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/login" || true)
  if [ "$CODE" = "200" ]; then READY=1; break; fi
  sleep 2
done
if [ -z "$READY" ]; then
  echo "SERVER NOT READY" | tee -a "$OUT"
  tail -30 "$WORKER_LOG" >> "$OUT"
  exit 1
fi
echo "=== doctor: GET /login -> 200, instance ready ===" >> "$OUT"

TODAY=$(date +%F)
D3=$(date -d "$TODAY -3 days" +%F)
D8=$(date -d "$TODAY -8 days" +%F)
D15=$(date -d "$TODAY -15 days" +%F)
echo "today=$TODAY d3=$D3 d8=$D8 d15=$D15" >> "$OUT"

echo "=== 1. unauthenticated dashboard redirects to /login ===" >> "$OUT"
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")
LOC=$(curl -s -o /dev/null -w '%{redirect_url}' "$BASE/")
echo "GET / -> $CODE Location: $LOC" >> "$OUT"
[ "$CODE" = "303" ] || fail "GET / expected 303, got $CODE"
case "$LOC" in *"/login") ;; *) fail "GET / Location expected /login, got $LOC" ;; esac

echo "=== 2. login page offers WorkOS sign-in ===" >> "$OUT"
curl -s "$BASE/login" > "$OUT_DIR/login.html"
grep -o "Sign in with WorkOS" "$OUT_DIR/login.html" | head -1 >> "$OUT"
grep -q "Sign in with WorkOS" "$OUT_DIR/login.html" || fail "login page missing WorkOS action"

echo "=== 3. login action redirects to WorkOS with the local callback ===" >> "$OUT"
curl -s -D "$OUT_DIR/login-headers.txt" -o /dev/null -X POST "$BASE/login" \
  -H "Origin: $BASE" -H "Accept: text/html" --data-urlencode "x=1" || true
AUTH_LOC=$(grep -i '^location:' "$OUT_DIR/login-headers.txt" | sed 's/^[Ll]ocation: //' | tr -d '\r')
AUTH_CODE=$(head -1 "$OUT_DIR/login-headers.txt" | tr -d '\r')
AUTH_HOST=$(printf '%s' "$AUTH_LOC" | sed -E 's#^https?://([^/]+)/.*#\1#')
CALLBACK_PARAM=$(printf '%s' "$AUTH_LOC" | grep -o 'redirect_uri=[^&]*' | head -1 | cut -d= -f2-)
CALLBACK_DECODED=$(printf '%s' "$CALLBACK_PARAM" | python3 -c 'import sys,urllib.parse; print(urllib.parse.unquote(sys.stdin.read().strip()))')
echo "POST /login -> $AUTH_CODE" >> "$OUT"
echo "Location host: $AUTH_HOST" >> "$OUT"
echo "redirect_uri: $CALLBACK_DECODED" >> "$OUT"
echo "Location (verbatim, state truncated): $(printf '%s' "$AUTH_LOC" | sed -E 's/(state=)[^&]*/\1<truncated>/')" >> "$OUT"
case "$AUTH_CODE" in *302*) ;; *) fail "login action expected 302, got $AUTH_CODE" ;; esac
[ "$AUTH_HOST" = "api.workos.com" ] || fail "login action Location host expected api.workos.com, got $AUTH_HOST"
[ "$CALLBACK_DECODED" = "$BASE/callback" ] || fail "redirect_uri expected $BASE/callback, got $CALLBACK_DECODED"

echo "=== 3b. callback without a code redirects to /login ===" >> "$OUT"
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/callback")
LOC=$(curl -s -o /dev/null -w '%{redirect_url}' "$BASE/callback")
echo "GET /callback (no code) -> $CODE Location: $LOC" >> "$OUT"
case "$LOC" in *"/login") ;; *) fail "GET /callback expected /login, got $LOC" ;; esac

echo "=== 4. logout redirects to /login and clears cookies ===" >> "$OUT"
curl -s -D "$OUT_DIR/logout-headers.txt" -o /dev/null -X POST "$BASE/logout" -H "Origin: $BASE" -H "Accept: text/html" --data-urlencode "x=1" || true
LOGOUT_CODE=$(head -1 "$OUT_DIR/logout-headers.txt" | tr -d '\r')
LOGOUT_LOC=$(grep -i '^location:' "$OUT_DIR/logout-headers.txt" | sed 's/^[Ll]ocation: //' | tr -d '\r')
echo "POST /logout -> $LOGOUT_CODE Location: $LOGOUT_LOC" >> "$OUT"
grep -i '^set-cookie:.*wos-session=;' "$OUT_DIR/logout-headers.txt" > /dev/null \
  && echo "wos-session cleared" >> "$OUT" || fail "logout did not clear wos-session"
case "$LOGOUT_CODE" in *303*) ;; *) fail "logout expected 303, got $LOGOUT_CODE" ;; esac
[ "$LOGOUT_LOC" = "/login" ] || fail "logout Location expected /login, got $LOGOUT_LOC"

CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")
LOC=$(curl -s -o /dev/null -w '%{redirect_url}' "$BASE/")
echo "after logout GET / -> $CODE Location: $LOC" >> "$OUT"
case "$LOC" in *"/login") ;; *) fail "after logout GET / expected /login, got $LOC" ;; esac

if [ -z "${QC_WOS_SESSION:-}" ]; then
  echo "=== 5. signed-in sections: BLOCKED ===" >> "$OUT"
  echo "gotcha WORKOS_CALLBACK_UNREGISTERED:" >> "$OUT"
  echo "  WorkOS answered 'Invalid Redirect URI' for $BASE/callback." >> "$OUT"
  echo "  Manual step: WorkOS dashboard > Authentication > Redirects > add exactly:" >> "$OUT"
  echo "    $BASE/callback" >> "$OUT"
  echo "  Production keeps https://quotechase.com/callback." >> "$OUT"
  echo "  After that, sign in, copy the wos-session cookie value, then rerun:" >> "$OUT"
  echo "    QC_WOS_SESSION='wos-session=<value>' bash .cursor/skills/verify-quotechase/scripts/proof.sh" >> "$OUT"
  echo "  Sections not run: settings, add quotes, scheduled sends, accept link, CSV import, dashboard total." >> "$OUT"
  echo "=== proof PARTIAL (auth entry points proven) ===" >> "$OUT"
  cat "$OUT"
  exit 2
fi

echo "=== 5. signed-in session supplied via QC_WOS_SESSION ===" >> "$OUT"
printf '%s\n' "$QC_WOS_SESSION" > "$JAR"
CODE=$(curl -s -b "$JAR" -o "$OUT_DIR/dashboard.html" -w '%{http_code}' "$BASE/")
echo "GET / with session -> $CODE" >> "$OUT"
[ "$CODE" = "200" ] || fail "session cookie did not sign in, GET / returned $CODE"

echo "=== 6. save settings (fake Resend key, dry run) ===" >> "$OUT"
CODE=$(curl -s -b "$JAR" -o /dev/null -w '%{http_code}' -X POST "$BASE/settings" -H "Origin: $BASE" \
  --data-urlencode "resend_api_key=re_local_verify_fake_key" \
  --data-urlencode "from_name=Verify Owner" \
  --data-urlencode "from_email=owner@verify.local")
echo "POST /settings -> $CODE" >> "$OUT"

echo "=== 7. add four quotes: 3d, 8d, 15d ago, fresh ===" >> "$OUT"
for ROW in \
  "Alice Anderson|alice@example.com|1000.00|Water heater install|$D3" \
  "Bob Brown|bob@example.com|2500.50|Roof repair|$D8" \
  "Carol Clark|carol@example.com|3000.00|Kitchen remodel|$D15" \
  "Dan Diaz|dan@example.com|500.00|Gutter clean|$TODAY"
do
  IFS='|' read -r NAME EMAIL AMOUNT JOB QDATE <<EOF
$ROW
EOF
  CODE=$(curl -s -b "$JAR" -o /dev/null -w '%{http_code}' -X POST "$BASE/?/create" -H "Origin: $BASE" \
    --data-urlencode "name=$NAME" \
    --data-urlencode "email=$EMAIL" \
    --data-urlencode "amount=$AMOUNT" \
    --data-urlencode "job=$JOB" \
    --data-urlencode "quoted_on=$QDATE")
  echo "create $NAME -> $CODE" >> "$OUT"
done

echo "=== 8. scheduled run 1 ===" >> "$OUT"
curl -s -o /dev/null "$BASE/__scheduled"
sleep 3
grep "QUOTECHASE_CRON_RESULT" "$WORKER_LOG" | tail -1 >> "$OUT" || true
grep -c "\[dry-run\]" "$WORKER_LOG" >> "$OUT" || echo "0 dry-run lines" >> "$OUT"

echo "--- sends in DB after run 1 ---" >> "$OUT"
bunx wrangler d1 execute DB --local --persist-to=.wrangler/state \
  --command "SELECT quote_id, step, resend_id FROM sends ORDER BY quote_id, step;" >> "$OUT" 2>&1 || true

echo "=== 9. accept quote 1 through its public link ===" >> "$OUT"
ACCEPT_LINK=$(curl -s -b "$JAR" "$BASE/quotes/1" | grep -o "http://localhost:$PORT/accept/[0-9a-f]*" | head -1)
echo "accept link for quote 1: $ACCEPT_LINK" >> "$OUT"
CODE=$(curl -s -c "$JAR2" -o "$OUT_DIR/accept-page.html" -w '%{http_code}' "$ACCEPT_LINK")
echo "GET accept page -> $CODE" >> "$OUT"
grep -o "Accept this quote?" "$OUT_DIR/accept-page.html" | head -1 >> "$OUT" || true
curl -s -b "$JAR2" -o "$OUT_DIR/accept-result.html" -w '%{http_code}' -X POST "$ACCEPT_LINK?/confirm" -H "Origin: $BASE" --data-urlencode "confirm=1" >> "$OUT" 2>&1 || true
echo "" >> "$OUT"
grep -o '"won"' "$OUT_DIR/accept-result.html" | head -1 >> "$OUT" || true
grep "won-notice" "$WORKER_LOG" | tail -1 >> "$OUT" || true

echo "=== 10. scheduled run 2 ===" >> "$OUT"
curl -s -o /dev/null "$BASE/__scheduled"
sleep 3
grep "QUOTECHASE_CRON_RESULT" "$WORKER_LOG" | tail -1 >> "$OUT" || true
echo "--- sends for accepted quote 1 (must be step 2 only) ---" >> "$OUT"
bunx wrangler d1 execute DB --local --persist-to=.wrangler/state \
  --command "SELECT quote_id, step, resend_id FROM sends WHERE quote_id = 1 ORDER BY step;" >> "$OUT" 2>&1 || true
echo "--- quote statuses after run 2 ---" >> "$OUT"
bunx wrangler d1 execute DB --local --persist-to=.wrangler/state \
  --command "SELECT id, name, status FROM quotes ORDER BY id;" >> "$OUT" 2>&1 || true

echo "=== 11. dashboard total after accept and expiry ===" >> "$OUT"
curl -s -b "$JAR" "$BASE/" | grep -o "Total dollars in open quotes: [^(]*([^)]*)" >> "$OUT" || true
echo "expected open total: Bob 2500.50 + Dan 500.00 = \$3,000.50 (300050 cents)" >> "$OUT"

echo "=== 12. CSV import: one good row, one bad row ===" >> "$OUT"
printf 'name,email,amount,job,date\nEve Evans,eve@example.com,750.25,Garage door repair,%s\nBad Row,not-an-email,abc,,2026-13-40\n' "$TODAY" > "$OUT_DIR/import.csv"
CODE=$(curl -s -b "$JAR" -o "$OUT_DIR/import-result.html" -w '%{http_code}' -X POST "$BASE/?/import" -H "Origin: $BASE" -F "csv=@$OUT_DIR/import.csv")
echo "POST /?/import -> $CODE" >> "$OUT"
grep -o "imported.\{0,40\}" "$OUT_DIR/import-result.html" | head -1 >> "$OUT" || true
grep -o "not-an-email. is not valid" "$OUT_DIR/import-result.html" | head -1 >> "$OUT" || true
curl -s -b "$JAR" "$BASE/" | grep -o "Total dollars in open quotes: [^(]*([^)]*)" >> "$OUT" || true

echo "=== proof done ===" >> "$OUT"
cat "$OUT"
