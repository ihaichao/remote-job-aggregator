#!/usr/bin/env bash
# A fresh cluster keeps migration, concurrency and browser tests away from developer data.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$(pg_config --bindir):$PATH"
work="$(mktemp -d /tmp/remotecn.XXXXXXXX)"
cleanup() {
  if [[ -n "${web:-}" ]]; then kill "$web" 2>/dev/null || true; fi
  if [[ -n "${api:-}" ]]; then kill "$api" 2>/dev/null || true; fi
  wait 2>/dev/null || true
  pg_ctl -D "$work/data" -m fast stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
free_port() {
  node -e "const s=require('node:net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"
}
pgport="$(free_port)"
initdb -D "$work/data" -A trust -U tester --locale=C -E UTF8 >/dev/null
pg_ctl -D "$work/data" -l "$work/log" -o "-h 127.0.0.1 -k $work -p $pgport" start
export DATABASE_URL="postgresql://tester@127.0.0.1:$pgport/postgres"
export TEST_DATABASE_URL="$DATABASE_URL"
export NEXT_TELEMETRY_DISABLED=1
pnpm prisma:generate
pnpm --filter @remote/backend exec prisma migrate deploy
pnpm test
pnpm --filter @remote/backend build
apiport="$(free_port)"
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export INTERNAL_API_URL="http://127.0.0.1:$apiport/api"
export E2E_API_URL="$INTERNAL_API_URL"
export TEST_MAIL="$work/email"
export RESEND_API_KEY=fake-mail-key
export DODO_PAYMENTS_MODE=test
export DODO_PAYMENTS_TEST_API_KEY=fake-key
export DODO_PAYMENTS_TEST_PRODUCT_ID=pdt_test
export DODO_PAYMENTS_TEST_WEBHOOK_SECRET="whsec_$(openssl rand -base64 32)"
webport="$(free_port)"
export BETTER_AUTH_URL="http://127.0.0.1:$webport"
NODE_ENV=test PORT="$apiport" node --require ./tests/providers.cjs apps/backend/dist/main.js &
api=$!
pnpm --filter @remote/web build
node apps/web/node_modules/next/dist/bin/next start apps/web -H 127.0.0.1 -p "$webport" &
web=$!
for n in {1..60}; do
  if curl -fs "$BETTER_AUTH_URL/api/member" >/dev/null; then break; fi
  sleep 0.5
done
node --test tests/member.test.mjs
