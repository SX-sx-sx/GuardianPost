#!/usr/bin/env bash
# GuardianPost lifecycle script: one command to set up, seed, and run both
# the FastAPI backend and the Next.js frontend.
#
#   ./start.sh setup     # create venv, install backend + frontend deps, make .env
#   ./start.sh seed      # load the demo (senior + family + 6 sample letters)
#   ./start.sh start     # run backend (:8000) and frontend (:3000)
#   ./start.sh stop      # stop both
#   ./start.sh status    # show what's running
#   ./start.sh           # = setup + seed + start

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
RUN_DIR="$ROOT/.run"
VENV="$BACKEND/.venv"

BACKEND_HOST="${LS_HOST:-127.0.0.1}"
BACKEND_PORT="${LS_PORT:-8000}"
FRONTEND_PORT="${LS_FRONTEND_PORT:-3000}"

mkdir -p "$RUN_DIR"

py() { "$VENV/bin/python" "$@"; }

# Pinned deps (Pillow 10.0.1, pydantic 2.5.3) have no prebuilt wheels for
# Python 3.13+, so pip falls back to a source build that fails. Prefer a
# 3.11/3.12 interpreter when available; allow override via LS_PYTHON.
pick_python() {
  if [ -n "${LS_PYTHON:-}" ]; then echo "$LS_PYTHON"; return; fi
  for cand in python3.12 python3.11; do
    if command -v "$cand" >/dev/null 2>&1; then echo "$cand"; return; fi
  done
  echo "python3"
}

setup() {
  echo "==> Backend: virtualenv + dependencies"
  if [ ! -d "$VENV" ]; then
    PYTHON_BIN="$(pick_python)"
    echo "    using $PYTHON_BIN ($("$PYTHON_BIN" --version 2>&1))"
    "$PYTHON_BIN" -m venv "$VENV"
  fi
  "$VENV/bin/pip" install --upgrade pip -q
  "$VENV/bin/pip" install -q -r "$BACKEND/requirements.txt"
  [ -f "$BACKEND/.env" ] || cp "$BACKEND/.env.example" "$BACKEND/.env"

  echo "==> Frontend: npm install"
  (cd "$FRONTEND" && npm install --no-audit --no-fund)

  echo "==> Setup complete."
}

seed() {
  echo "==> Seeding demo data"
  (cd "$BACKEND" && "$VENV/bin/python" -m app.scripts.seed_demo --reset)
}

start() {
  stop || true

  echo "==> Starting backend on http://$BACKEND_HOST:$BACKEND_PORT"
  (cd "$BACKEND" && nohup "$VENV/bin/uvicorn" app.main:app \
    --host "$BACKEND_HOST" --port "$BACKEND_PORT" \
    > "$RUN_DIR/backend.log" 2>&1 & echo $! > "$RUN_DIR/backend.pid")

  echo "==> Starting frontend on http://localhost:$FRONTEND_PORT"
  clean_next_cache
  (cd "$FRONTEND" && LS_BACKEND_URL="http://$BACKEND_HOST:$BACKEND_PORT" \
    nohup npm run dev -- --port "$FRONTEND_PORT" \
    > "$RUN_DIR/frontend.log" 2>&1 & echo $! > "$RUN_DIR/frontend.pid")

  sleep 2
  echo ""
  echo "GuardianPost is starting up."
  echo "  Open:     http://localhost:$FRONTEND_PORT"
  echo "  Owner:   sarah@demo.guardianpost  password 1234"
  echo "  Member:  margaret@demo.guardianpost  password 0000"
  echo "  Logs:     $RUN_DIR/backend.log  |  $RUN_DIR/frontend.log"
}

stop() {
  for name in backend frontend; do
    pidfile="$RUN_DIR/$name.pid"
    if [ -f "$pidfile" ]; then
      pid="$(cat "$pidfile")"
      if kill -0 "$pid" 2>/dev/null; then
        echo "==> Stopping $name (pid $pid)"
        pkill -P "$pid" 2>/dev/null || true
        kill "$pid" 2>/dev/null || true
      fi
      rm -f "$pidfile"
    fi
  done
  # Kill stray dev servers (e.g. after manual restarts, npm run build, or another agent).
  pkill -f "$FRONTEND/node_modules/.bin/next dev" 2>/dev/null || true
  pkill -f "next-server" 2>/dev/null || true
  pkill -f "$VENV/bin/uvicorn app.main:app" 2>/dev/null || true
  sleep 1
}

clean_next_cache() {
  # next build + next dev share .next; mixing them causes 404/500 on JS chunks.
  for _ in 1 2 3; do
    rm -rf "$FRONTEND/.next" 2>/dev/null && return 0
    sleep 1
  done
  echo "ERROR: could not remove $FRONTEND/.next — stop all 'next dev' processes and retry."
  exit 1
}

status() {
  for name in backend frontend; do
    pidfile="$RUN_DIR/$name.pid"
    if [ -f "$pidfile" ] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
      echo "$name: running (pid $(cat "$pidfile"))"
    else
      echo "$name: stopped"
    fi
  done
}

case "${1:-all}" in
  setup) setup ;;
  seed) seed ;;
  start) start ;;
  stop) stop ;;
  status) status ;;
  all)
    setup
    seed
    start
    ;;
  ollama)
    bash "$ROOT/scripts/setup-ollama.sh" "${2:-}"
    ;;
  *)
    echo "Usage: ./start.sh {setup|seed|start|stop|status|ollama [model]}"
    exit 1
    ;;
esac
