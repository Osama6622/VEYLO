#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <path-to-veylo-backup.archive.gz>" >&2
  exit 1
fi

ARCHIVE_FILE="$1"
MONGODB_URI="${MONGODB_URI:-mongodb://127.0.0.1:27017/veylo}"

if [[ ! -f "${ARCHIVE_FILE}" ]]; then
  echo "Backup archive not found: ${ARCHIVE_FILE}" >&2
  exit 1
fi

echo "[VEYLO Restore] Restoring ${ARCHIVE_FILE} into MongoDB..."
mongorestore --uri="${MONGODB_URI}" --archive="${ARCHIVE_FILE}" --gzip --drop
echo "[VEYLO Restore] Complete."
