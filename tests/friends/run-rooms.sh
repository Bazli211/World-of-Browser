#!/usr/bin/env bash
set -euo pipefail
# No deployment, account or live service. Use a fresh local pass for each job.
export WRANGLER_SEND_METRICS=false
ROOM_PASS=$(node -p 'crypto.randomUUID()')
export ROOM_PASS
echo "::add-mask::$ROOM_PASS"
cd rooms
test ! -e .dev.vars
umask 077
printf 'ROOM_PASS=%s\n' "$ROOM_PASS" > .dev.vars
../node_modules/.bin/wrangler dev --local --ip 127.0.0.1 --port 8787 >worker.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f .dev.vars' EXIT
for i in {1..60}; do
  if curl -fsS -o /dev/null http://127.0.0.1:8787/ 2>/dev/null; then break; fi
  sleep 1
done
curl -fsS -o /dev/null http://127.0.0.1:8787/ || { tail -30 worker.log; exit 1; }
(cd .. && node tests/friends/rooms-browser.mjs)
