#!/bin/sh
set -eu

BACKEND_DIR="/app/backend"

echo "===== testsys entrypoint start ====="
echo "BACKEND_DIR=${BACKEND_DIR}"

if [ ! -f "${BACKEND_DIR}/dist/app.js" ]; then
  echo "Missing backend entry file: ${BACKEND_DIR}/dist/app.js" >&2
  exit 1
fi

cd "${BACKEND_DIR}"

if [ "${PRISMA_DB_PUSH:-true}" = "true" ]; then
  echo "== Sync Prisma schema to database =="
  npx prisma db push --skip-generate
fi

echo "== Start app =="
exec node dist/app.js
