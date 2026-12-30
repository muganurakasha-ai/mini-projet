#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
python3 -m venv engine/.venv
(cd server && npm install)
(cd client && npm install)
[ -f "$ROOT/server/.env" ] || { echo "server/.env is missing. Restore the supplied server/.env file before starting."; exit 1; }
echo "Setup complete. Python engine uses only the standard library. Run ./start.sh"
