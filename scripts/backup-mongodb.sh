#!/usr/bin/env bash
set -euo pipefail

MONGODB_URI="${MONGODB_URI:-mongodb://127.0.0.1:27017/veylo}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +"%Y%m%dT%H%M%SZ")"
OUT_FILE="${BACKUP_DIR}/veylo-${TIMESTAMP}.archive.gz"

mkdir -p "${BACKUP_DIR}"
echo "[VEYLO Backup] Starting MongoDB backup to ${OUT_FILE}..."
mongodump --uri="${MONGODB_URI}" --archive="${OUT_FILE}" --gzip

echo "[VEYLO Backup] Pruning archives older than ${BACKUP_RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "veylo-*.archive.gz" -mtime +"${BACKUP_RETENTION_DAYS}" -delete || true

ls -lh "${OUT_FILE}"
echo "[VEYLO Backup] Done."
