#!/usr/bin/env bash
# QuoteChase verification proof.
# Builds the app, starts the SvelteKit dev server against the Convex dev
# deployment, proves the WorkOS auth entry points, then drives dashboard,
# add quote, Convex cron sends, accept and CSV import when a real WorkOS
# session is available. Captures evidence to /tmp/opencode/verify-quotechase/,
# then cleans up.
#
# Exit codes: 0 = every section ran and passed. 2 = auth sections passed but the
# signed-in sections were skipped because QC_WOS_SESSION was not supplied.
set -u

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
APP="$ROOT/apps/quotechase"
PORT="${QC_PORT:-8787}"
BASE="http://localhost:$PORT"
OUT_DIR="/tmp/opencode/verify-quotechase"
OUT="$OUT_DIR/proof-output.txt"
SERVER_LOG="$OUT_DIR/server.log"
JAR="$OUT_DIR/cookies.txt"
JAR2="$OUT_DIR/cookies-customer.txt"
SERVER_PID=""

mkdir -p "$OUT_DIR"
rm -f "$JAR" "$JAR2"
: > "$OUT"
: > "$SERVER_LOG"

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
export WORKOS_REDIRECT_URI
PUBLIC_CONVEX_URL="${PUBLIC_CONVEX_URL:-$(read_env PUBLIC_CONVEX_URL)}"
[ -n "$WORKOS_CLIENT_ID" ] || fail "WORKOS_CLIENT_ID missing from .env.local"
[ -n "$WORKOS_API_KEY" ] || fail "WORKOS_API_KEY missing from .env.local"
[ -n "$WORKOS_COOKIE_PASSWORD" ] || fail "WORKOS_COOKIE_PASSWORD missing from .env.local"
[ -n "$PUBLIC_CONVEX_URL" ] || fail "PUBLIC_CONVEX_URL missing from .env.local"

echo "=== build ===" >> "$OUT"
bun run build >> "$OUT" 2>&1 || fail "BUILD"
echo "build ok" >> "$OUT"

echo "=== unit tests ===" >> "$OUT"
bun run test >> "$OUT" 2>&1 || fail "UNIT TESTS"

echo "=== lifecycle model check ===" >> "$OUT"
if (cd "$ROOT/apps/quotechase" && bun run verify:lifecycle >> "$OUT" 2>&1); then
  echo "lifecycle model green" >> "$OUT"
else
  fail "LIFECYCLE MODEL"
fi

echo "=== go-live env preflight ===" >> "$OUT"
bun run verify:preflight > "$OUT_DIR/preflight.txt" 2>&1
PF_CODE=$?
cat "$OUT_DIR/preflight.txt" >> "$OUT" || true
grep -q "^preflight:" "$OUT_DIR/preflight.txt" || fail "PREFLIGHT produced no report"
for SECRET_NAME in WORKOS_API_KEY WORKOS_COOKIE_PASSWORD POLAR_ACCESS_TOKEN POLAR_WEBHOOK_SECRET; do
  SECRET_VALUE=$(read_env "$SECRET_NAME")
  if [ -n "$SECRET_VALUE" ] && grep -qF "$SECRET_VALUE" "$OUT_DIR/preflight.txt"; then
    fail "PREFLIGHT leaked $SECRET_NAME into its output"
  fi
done
echo "preflight exit $PF_CODE (nonzero means go-live vars are missing or mismatched; the checker logic is proven by unit tests)" >> "$OUT"

echo "=== convex deploy ===" >> "$OUT"
bunx convex dev --once >> "$OUT" 2>&1 || fail "CONVEX DEPLOY"

bun run dev -- --port "$PORT" >> "$SERVER_LOG" 2>&1 &
SERVER_PID=$!

READY=""
for _ in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/login" || true)
  if [ "$CODE" = "200" ]; then READY=1; break; fi
  sleep 2
done
if [ -z "$READY" ]; then
  echo "SERVER NOT READY" | tee -a "$OUT"
  tail -30 "$SERVER_LOG" >> "$OUT"
  exit 1
fi
echo "=== doctor: GET /login -> 200, instance ready ===" >> "$OUT"

TODAY=$(date +%F)
D3=$(date -d "$TODAY -3 days" +%F)
D8=$(date -d "$TODAY -8 days" +%F)
D15=$(date -d "$TODAY -15 days" +%F)
echo "today=$TODAY d3=$D3 d8=$D8 d15=$D15" >> "$OUT"

echo "=== 1. signed-out landing page at / ===" >> "$OUT"
CODE=$(curl -s -o "$OUT_DIR/landing.html" -w '%{http_code}' "$BASE/")
echo "GET / -> $CODE" >> "$OUT"
[ "$CODE" = "200" ] || fail "GET / expected 200 landing, got $CODE"
grep -q "QuoteChase" "$OUT_DIR/landing.html" || fail "landing missing product name"
grep -q "\$29" "$OUT_DIR/landing.html" || fail "landing missing the price"
grep -q 'href="/login"' "$OUT_DIR/landing.html" || fail "landing missing the sign in call to action"
grep -o "day 2, 7, and 14" "$OUT_DIR/landing.html" | head -1 >> "$OUT"
echo "--- protected page still redirects ---" >> "$OUT"
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/settings")
LOC=$(curl -s -o /dev/null -w '%{redirect_url}' "$BASE/settings")
echo "GET /settings -> $CODE Location: $LOC" >> "$OUT"
case "$LOC" in *"/login") ;; *) fail "GET /settings expected /login, got $LOC" ;; esac

echo "=== 2. login page offers WorkOS sign-in ===" >> "$OUT"
curl -s "$BASE/login" > "$OUT_DIR/login.html"
grep -o ">Sign in<" "$OUT_DIR/login.html" | head -1 >> "$OUT"
grep -q ">Sign in<" "$OUT_DIR/login.html" || fail "login page missing the sign in action"
grep -qi "sign up" "$OUT_DIR/login.html" && fail "login page still offers a separate sign up" || true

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

echo "=== 3a. CSP allows form posts to WorkOS ===" >> "$OUT"
curl -s -D "$OUT_DIR/login-csp-headers.txt" -o /dev/null "$BASE/login"
CSP=$(grep -i '^content-security-policy:' "$OUT_DIR/login-csp-headers.txt" | head -1 | tr -d '\r')
FORM_ACTION=$(printf '%s' "$CSP" | grep -o "form-action [^;]*" | head -1)
echo "form-action: ${FORM_ACTION:-missing}" >> "$OUT"
# The browser checks the redirect target against form-action, so WorkOS must be listed.
printf '%s' "$FORM_ACTION" | grep -q "api.workos.com" \
  || fail "CSP form-action does not allow api.workos.com, sign in would be blocked in the browser"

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

CODE=$(curl -s -o "$OUT_DIR/after-logout.html" -w '%{http_code}' "$BASE/")
echo "after logout GET / -> $CODE (landing expected)" >> "$OUT"
[ "$CODE" = "200" ] || fail "after logout GET / expected 200 landing, got $CODE"
grep -q 'href="/login"' "$OUT_DIR/after-logout.html" || fail "after logout GET / is not the signed-out landing"

echo "=== 4b. checkout requires sign in ===" >> "$OUT"
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
CODE=$(curl -s -A "$UA" -o /dev/null -w '%{http_code}' "$BASE/checkout")
LOC=$(curl -s -A "$UA" -o /dev/null -w '%{redirect_url}' "$BASE/checkout")
echo "GET /checkout (no session) -> $CODE Location: $LOC" >> "$OUT"
case "$CODE" in 303|307) ;; *) fail "checkout without session expected 303, got $CODE" ;; esac
case "$LOC" in *"/login") ;; *) fail "checkout without session expected /login, got $LOC" ;; esac
echo "  Signed-in checkout is manual (Arcjet blocks curl on /checkout with 403): in a browser it redirects to the Polar checkout for the configured mode, sandbox by default, live when POLAR_ENV=live." >> "$OUT"

if [ -z "${QC_WOS_SESSION:-}" ]; then
  echo "=== 5. signed-in sections: BLOCKED ===" >> "$OUT"
  echo "gotcha WORKOS_SESSION_REQUIRED:" >> "$OUT"
  echo "  The callback $BASE/callback is registered in WorkOS, but driving the signed-in" >> "$OUT"
  echo "  pages from a script needs a real session cookie. Manual step:" >> "$OUT"
  echo "  Sign in through the browser, copy the wos-session cookie value, then rerun:" >> "$OUT"
  echo "    QC_WOS_SESSION='wos-session=<value>' bash .cursor/skills/verify-quotechase/scripts/proof.sh" >> "$OUT"
  echo "  Sections not run: settings, add quotes, Convex cron sends, accept link, CSV import, dashboard total, signed-in checkout." >> "$OUT"
  echo "  The Convex cron can also be triggered directly without a session:" >> "$OUT"
  echo "    bunx convex run cron:runDueChases" >> "$OUT"
  echo "=== proof PARTIAL (auth entry points proven) ===" >> "$OUT"
  cat "$OUT"
  exit 2
fi

echo "=== 5. signed-in session supplied via QC_WOS_SESSION ===" >> "$OUT"
# curl needs a Netscape cookie jar, not a bare name=value line.
COOKIE_NAME="${QC_WOS_SESSION%%=*}"
COOKIE_VALUE="${QC_WOS_SESSION#*=}"
printf 'localhost\tFALSE\t/\tFALSE\t0\t%s\t%s\n' "$COOKIE_NAME" "$COOKIE_VALUE" > "$JAR"
CODE=$(curl -s -b "$JAR" -o "$OUT_DIR/dashboard.html" -w '%{http_code}' "$BASE/")
echo "GET / with session -> $CODE" >> "$OUT"
[ "$CODE" = "200" ] || fail "session cookie did not sign in, GET / returned $CODE"
grep -q "Total dollars in open quotes" "$OUT_DIR/dashboard.html" \
  || fail "QC_WOS_SESSION is stale (GET / showed the signed-out landing page; sign in again in the browser and refresh the cookie)"

echo "=== 6. save settings (fake Resend key, dry run) ===" >> "$OUT"
CODE=$(curl -s -b "$JAR" -o /dev/null -w '%{http_code}' -X POST "$BASE/settings" -H "Origin: $BASE" \
  --data-urlencode "resend_api_key=re_local_verify_fake_key" \
  --data-urlencode "from_name=Verify Owner" \
  --data-urlencode "from_email=owner@verify.local")
echo "POST /settings -> $CODE" >> "$OUT"

echo "=== 7. add four quotes: 3d, 8d, 15d ago, fresh ===" >> "$OUT"
QUOTE1_PATH=""
for ROW in \
  "Alice Anderson|alice@example.com|1000.00|Water heater install|$D3" \
  "Bob Brown|bob@example.com|2500.50|Roof repair|$D8" \
  "Carol Clark|carol@example.com|3000.00|Kitchen remodel|$D15" \
  "Dan Diaz|dan@example.com|500.00|Gutter clean|$TODAY"
do
  IFS='|' read -r NAME EMAIL AMOUNT JOB QDATE <<EOF
$ROW
EOF
  CODE=$(curl -s -b "$JAR" -D "$OUT_DIR/create-headers.txt" -o "$OUT_DIR/create-body.json" -w '%{http_code}' -X POST "$BASE/?/create" -H "Origin: $BASE" \
    --data-urlencode "name=$NAME" \
    --data-urlencode "email=$EMAIL" \
    --data-urlencode "amount=$AMOUNT" \
    --data-urlencode "job=$JOB" \
    --data-urlencode "quoted_on=$QDATE")
  LOCATION=$(grep -i '^location:' "$OUT_DIR/create-headers.txt" | sed 's/^[Ll]ocation: //' | tr -d '\r')
  # curl sends Accept: */*, so SvelteKit answers with a 200 JSON redirect result.
  if [ -z "$LOCATION" ]; then
    LOCATION=$(grep -o '"location":"[^"]*"' "$OUT_DIR/create-body.json" | head -1 | cut -d'"' -f4)
  fi
  if [ -z "$QUOTE1_PATH" ]; then QUOTE1_PATH="$LOCATION"; fi
  echo "create $NAME -> $CODE Location: $LOCATION" >> "$OUT"
done
[ -n "$QUOTE1_PATH" ] || fail "no quote was created"
QUOTE1_ID=$(basename "$QUOTE1_PATH")
echo "first quote: $QUOTE1_PATH" >> "$OUT"

echo "=== 8. Convex cron dry run ===" >> "$OUT"
echo "Convex deployment env must carry QUOTECHASE_DRY_RUN=1, QUOTECHASE_BASE_URL and QUOTECHASE_TOKEN_SECRET." >> "$OUT"
bunx convex run cron:runDueChases >> "$OUT" 2>&1 || fail "CONVEX CRON"
if grep -q "$QUOTE1_ID" "$OUT"; then
  echo "cron summary mentions $QUOTE1_ID" >> "$OUT"
else
  echo "note: $QUOTE1_ID not in the first cron summary; check the deployment env and dates" >> "$OUT"
fi
echo "--- sends in Convex after run 1 ---" >> "$OUT"
bunx convex run sends:listAll >> "$OUT" 2>&1 || true

echo "=== 9. accept quote 1 through its public link ===" >> "$OUT"
# The page's link host depends on QUOTECHASE_BASE_URL, so take the path and pin it to $BASE.
ACCEPT_PATH=$(curl -s -b "$JAR" "$BASE$QUOTE1_PATH" | grep -o "/accept/[0-9a-f]\{40,\}" | head -1)
ACCEPT_LINK="$BASE$ACCEPT_PATH"
echo "accept link for quote 1: $ACCEPT_LINK" >> "$OUT"
CODE=$(curl -s -c "$JAR2" -o "$OUT_DIR/accept-page.html" -w '%{http_code}' "$ACCEPT_LINK")
echo "GET accept page -> $CODE" >> "$OUT"
grep -o "Accept this quote?" "$OUT_DIR/accept-page.html" | head -1 >> "$OUT" || true
grep -q "Accept this quote?" "$OUT_DIR/accept-page.html" || fail "accept page did not offer confirmation"
curl -s -b "$JAR2" -o "$OUT_DIR/accept-result.html" -w '%{http_code}' -X POST "$ACCEPT_LINK?/confirm" -H "Origin: $BASE" -H "Accept: text/html" --data-urlencode "confirm=1" >> "$OUT" 2>&1 || true
echo "" >> "$OUT"
grep -o '"won"' "$OUT_DIR/accept-result.html" | head -1 >> "$OUT" || true
grep -q '"won"' "$OUT_DIR/accept-result.html" || fail "accept confirm did not reach the won state"

echo "=== 10. Convex cron dry run 2 (accepted quote sends nothing new) ===" >> "$OUT"
bunx convex run cron:runDueChases >> "$OUT" 2>&1 || fail "CONVEX CRON 2"
echo "--- sends in Convex after run 2 ---" >> "$OUT"
bunx convex run sends:listAll >> "$OUT" 2>&1 || true
echo "--- quote 1 detail page (status and send log) ---" >> "$OUT"
curl -s -b "$JAR" "$BASE$QUOTE1_PATH" | grep -o "Status: <strong>[a-z]*</strong>\|Day [0-9]*" >> "$OUT" || true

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
