#!/bin/sh
set -eu

PUID="${PUID:-1001}"
PGID="${PGID:-1001}"
DB_DIR="$(dirname "${WAXLY_DB_PATH:-/app/data/waxly.db}")"

mkdir -p /app/data /app/data/uploads /app/data/hf-cache "$DB_DIR"

if [ "$(id -u)" = "0" ]; then
  chown -R "${PUID}:${PGID}" /app/data "$DB_DIR"
  exec gosu "${PUID}:${PGID}" "$@"
fi

exec "$@"
