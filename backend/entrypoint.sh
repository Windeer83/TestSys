#!/bin/sh
set -eu

BACKEND_DIR="${BACKEND_DIR:-/app/backend}"

if [ ! -d "${BACKEND_DIR}/dist" ]; then
  echo "Missing ${BACKEND_DIR}/dist. Please run the backend build before starting." >&2
  exit 1
fi

if [ ! -f "${BACKEND_DIR}/dist/app.js" ]; then
  echo "Missing backend entry file: ${BACKEND_DIR}/dist/app.js" >&2
  exit 1
fi

cd "${BACKEND_DIR}"

if [ "${PRISMA_DB_PUSH:-true}" = "true" ]; then
  npx prisma db push --skip-generate
fi

exec node dist/app.js
