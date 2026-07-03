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

DB_SCHEMA="${DB_SCHEMA:-}"
DB_INIT_MODE="${DB_INIT_MODE:-safe}"

if [ -n "${DATABASE_URL:-}" ]; then
  DATABASE_URL="$(node <<'NODE'
const raw = process.env.DATABASE_URL;
const schema = (process.env.DB_SCHEMA || '').trim();

try {
  const url = new URL(raw);
  if (!url.pathname || url.pathname === '/') {
    url.pathname = '/postgres';
  }
  if (schema && !url.searchParams.has('schema')) {
    url.searchParams.set('schema', schema);
  }
  process.stdout.write(url.toString());
} catch (error) {
  console.error(`Invalid DATABASE_URL: ${error.message}`);
  process.exit(1);
}
NODE
)"
  export DATABASE_URL

  EFFECTIVE_DB_SCHEMA="$(node <<'NODE'
const url = new URL(process.env.DATABASE_URL);
process.stdout.write(url.searchParams.get('schema') || process.env.DB_SCHEMA || 'public');
NODE
)"
  export EFFECTIVE_DB_SCHEMA

  case "${EFFECTIVE_DB_SCHEMA}" in
    *[!A-Za-z0-9_]* | "")
      echo "Invalid database schema: ${EFFECTIVE_DB_SCHEMA}. Use letters, numbers, and underscores only." >&2
      exit 1
      ;;
  esac

  node <<'NODE'
const url = new URL(process.env.DATABASE_URL);
console.log(`DATABASE_URL target: database="${url.pathname.slice(1)}", schema="${url.searchParams.get('schema') || 'public'}"`);
NODE
fi

if [ "${PRISMA_DB_PUSH:-}" = "true" ] && [ "${DB_INIT_MODE}" != "push" ]; then
  echo "PRISMA_DB_PUSH=true is ignored unless DB_INIT_MODE=push. Using DB_INIT_MODE=${DB_INIT_MODE}."
fi

case "${DB_INIT_MODE}" in
  safe)
    if [ -z "${DATABASE_URL:-}" ]; then
      echo "DATABASE_URL is required when DB_INIT_MODE=safe." >&2
      exit 1
    fi

    echo "== Safely initialize application tables =="
    npx prisma db execute --file prisma/init.sql --url "${DATABASE_URL}"
    ;;
  push)
    if [ -z "${DATABASE_URL:-}" ]; then
      echo "DATABASE_URL is required when DB_INIT_MODE=push." >&2
      exit 1
    fi

    echo "== Sync Prisma schema to database with prisma db push =="
    npx prisma db push --skip-generate
    ;;
  none | false)
    echo "== Skip database initialization =="
    ;;
  *)
    echo "Invalid DB_INIT_MODE: ${DB_INIT_MODE}. Use safe, push, or none." >&2
    exit 1
    ;;
esac

echo "== Start app =="
exec node dist/app.js
