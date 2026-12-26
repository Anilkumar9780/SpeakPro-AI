#!/bin/sh
set -e

# Ensure persistent data directories exist inside the mounted volume
mkdir -p /app/data/models /app/data/accounts /app/data/dev-mail /app/data/uploads

# Initialize SQLite schemas safely (idempotent) before launching Uvicorn
python -c "from backend.database.db import init_db; init_db()" || {
  echo "[entrypoint] Warning: init_db() returned non-zero; continuing to server startup."
}

echo "[entrypoint] Starting SpeakPro AI backend on ${HOST:-0.0.0.0}:${PORT:-8000}..."
exec "$@"
