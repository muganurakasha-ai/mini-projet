#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f "$ROOT/server/.env" ]; then echo "server/.env is missing. Restore the supplied configuration file."; exit 1; fi
if [ ! -d "$ROOT/engine/.venv" ] || [ ! -d "$ROOT/server/node_modules" ] || [ ! -d "$ROOT/client/node_modules" ]; then
  echo "Run ./setup.sh first (or install Python/npm dependencies manually)."; exit 1
fi
(cd "$ROOT/engine" && .venv/bin/python run.py) & ENGINE_PID=$!
(cd "$ROOT/server" && npm run dev) & API_PID=$!
(cd "$ROOT/client" && npm run dev) & CLIENT_PID=$!
trap 'kill $ENGINE_PID $API_PID $CLIENT_PID 2>/dev/null || true' INT TERM EXIT
wait
