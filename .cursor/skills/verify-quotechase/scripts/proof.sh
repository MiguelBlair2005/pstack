#!/usr/bin/env bash
# QuoteChase verification proof.
# Builds the app, applies the schema to a throwaway local D1, starts wrangler dev
# in dry run mode, drives setup, add quote, scheduled sends, and the accept flow,
# captures evidence to /tmp/opencode/verify-quotechase/, then cleans up.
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

cd "$APP" || exit 1

echo "=== build ===" >> "$OUT"
bun run build >> "$OUT" 2>&1 || { echo "BUILD FAILED" | tee -a "$OUT"; exit 1; }
echo "build ok" >> "$OUT"

rm -rf .wrangler/state
bunx wrangler d1 execute DB --local --file=schema.sql --persist-to=.wrangler/state >> "$OUT" 2>&1 \
  || { echo "SCHEMA FAILED" | tee -a "$OUT"; exit 1; }
echo "schema applied to local D1" >> "$OUT"

bunx wrangler dev --local --port "$PORT" --test-scheduled \
  --var QUOTECHASE_DRY_RUN:1 \
  --var QUOTECHASE_TOKEN_SECRET:verify-local-secret \
  --var QUOTECHASE_BASE_URL:"$BASE" \
  --persist-to=.wrangler/state >> "$WORKER_LOG" 2>&1 &
SERVER_PID=$!

READY=""
for _ in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/setup" || true)
  if [ "$CODE" = "200" ]; then READY=1; break; fi
  sleep 2
done
if [ -z "$READY" ]; then
  echo "SERVER NOT READY" | tee -a "$OUT"
  tail -30 "$WORKER_LOG" >> "$OUT"
  exit 1
fi
echo "=== doctor: GET /setup -> 200, instance ready ===" >> "$OUT"

TODAY=$(date +%F)
D3=$(date -d "$TODAY -3 days" +%F)
D8=$(date -d "$TODAY -8 days" +%F)
D15=$(date -d "$TODAY -15 days" +%F)
echo "today=$TODAY d3=$D3 d8=$D8 d15=$D15" >> "$OUT"

echo "=== 1. setup owner ===" >> "$OUT"
CODE=$(curl -s -c "$JAR" -o /dev/null -w '%{http_code}' -X POST "$BASE/setup" -H "Origin: $BASE" \
  --data-urlencode "name=Verify Owner" \
  --data-urlencode "email=owner@verify.local" \
  --data-urlencode "password=verify-password-1")
echo "POST /setup -> $CODE" >> "$OUT"
[ "$CODE" = "200" ] || { echo "SETUP FAILED code=$CODE" | tee -a "$OUT"; exit 1; }

echo "=== 2. dashboard reachable after setup ===" >> "$OUT"
CODE=$(curl -s -b "$JAR" -o "$OUT_DIR/dashboard-after-setup.html" -w '%{http_code}' "$BASE/")
echo "GET / -> $CODE" >> "$OUT"

echo "=== 3. save settings (fake Resend key, dry run) ===" >> "$OUT"
CODE=$(curl -s -b "$JAR" -o /dev/null -w '%{http_code}' -X POST "$BASE/settings" -H "Origin: $BASE" \
  --data-urlencode "resend_api_key=re_local_verify_fake_key" \
  --data-urlencode "from_name=Verify Owner" \
  --data-urlencode "from_email=owner@verify.local")
echo "POST /settings -> $CODE" >> "$OUT"

echo "=== 4. add four quotes: 3d, 8d, 15d ago, fresh ===" >> "$OUT"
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

echo "=== 5. scheduled run 1 ===" >> "$OUT"
curl -s -o /dev/null "$BASE/__scheduled"
sleep 3
grep "QUOTECHASE_CRON_RESULT" "$WORKER_LOG" | tail -1 >> "$OUT" || true
grep -c "\[dry-run\]" "$WORKER_LOG" >> "$OUT" || echo "0 dry-run lines" >> "$OUT"

echo "--- sends in DB after run 1 ---" >> "$OUT"
bunx wrangler d1 execute DB --local --persist-to=.wrangler/state \
  --command "SELECT quote_id, step, resend_id FROM sends ORDER BY quote_id, step;" >> "$OUT" 2>&1 || true

echo "=== 6. accept quote 1 through its public link ===" >> "$OUT"
ACCEPT_LINK=$(curl -s -b "$JAR" "$BASE/quotes/1" | grep -o "http://localhost:$PORT/accept/[0-9a-f]*" | head -1)
echo "accept link for quote 1: $ACCEPT_LINK" >> "$OUT"
CODE=$(curl -s -c "$JAR2" -o "$OUT_DIR/accept-page.html" -w '%{http_code}' "$ACCEPT_LINK")
echo "GET accept page -> $CODE" >> "$OUT"
grep -o "Accept this quote?" "$OUT_DIR/accept-page.html" | head -1 >> "$OUT" || true
curl -s -b "$JAR2" -o "$OUT_DIR/accept-result.html" -w '%{http_code}' -X POST "$ACCEPT_LINK?/confirm" -H "Origin: $BASE" --data-urlencode "confirm=1" >> "$OUT" 2>&1 || true
echo "" >> "$OUT"
grep -o '"won"' "$OUT_DIR/accept-result.html" | head -1 >> "$OUT" || true
grep "won-notice" "$WORKER_LOG" | tail -1 >> "$OUT" || true

echo "=== 7. scheduled run 2 ===" >> "$OUT"
curl -s -o /dev/null "$BASE/__scheduled"
sleep 3
grep "QUOTECHASE_CRON_RESULT" "$WORKER_LOG" | tail -1 >> "$OUT" || true
echo "--- sends for accepted quote 1 (must be step 2 only) ---" >> "$OUT"
bunx wrangler d1 execute DB --local --persist-to=.wrangler/state \
  --command "SELECT quote_id, step, resend_id FROM sends WHERE quote_id = 1 ORDER BY step;" >> "$OUT" 2>&1 || true
echo "--- quote statuses after run 2 ---" >> "$OUT"
bunx wrangler d1 execute DB --local --persist-to=.wrangler/state \
  --command "SELECT id, name, status FROM quotes ORDER BY id;" >> "$OUT" 2>&1 || true

echo "=== 8. dashboard total after accept and expiry ===" >> "$OUT"
curl -s -b "$JAR" "$BASE/" | grep -o "Total dollars in open quotes: [^(]*([^)]*)" >> "$OUT" || true
echo "expected open total: Bob 2500.50 + Dan 500.00 = \$3,000.50 (300050 cents)" >> "$OUT"

echo "=== 9. CSV import: one good row, one bad row ===" >> "$OUT"
printf 'name,email,amount,job,date\nEve Evans,eve@example.com,750.25,Garage door repair,%s\nBad Row,not-an-email,abc,,2026-13-40\n' "$TODAY" > "$OUT_DIR/import.csv"
CODE=$(curl -s -b "$JAR" -o "$OUT_DIR/import-result.html" -w '%{http_code}' -X POST "$BASE/?/import" -H "Origin: $BASE" -F "csv=@$OUT_DIR/import.csv")
echo "POST /?/import -> $CODE" >> "$OUT"
grep -o "imported.\{0,40\}" "$OUT_DIR/import-result.html" | head -1 >> "$OUT" || true
grep -o "not-an-email. is not valid" "$OUT_DIR/import-result.html" | head -1 >> "$OUT" || true
curl -s -b "$JAR" "$BASE/" | grep -o "Total dollars in open quotes: [^(]*([^)]*)" >> "$OUT" || true

echo "=== proof done ===" >> "$OUT"
cat "$OUT"
