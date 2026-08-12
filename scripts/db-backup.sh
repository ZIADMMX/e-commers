#!/bin/bash

# Signal Gym SaaS - PostgreSQL Automatic Backup Script (Linux / Bash)
CONTAINER_NAME="signal_postgres"
DB_NAME="signal_db"
DB_USER="postgres"
BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_FILE="${BACKUP_DIR}/signal_backup_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "📦 Starting PostgreSQL Backup for [${DB_NAME}]..."

docker exec -t "$CONTAINER_NAME" pg_dump -U "$DB_USER" -d "$DB_NAME" | gzip > "$BACKUP_FILE"

if [ $? -eq 0 ]; then
  echo "✅ Backup successfully created at: ${BACKUP_FILE}"
  # Keep only backups from the last 30 days
  find "$BACKUP_DIR" -type f -name "signal_backup_*.sql.gz" -mtime +30 -delete
else
  echo "❌ Backup Failed!"
  exit 1
fi
