#!/usr/bin/env bash
# Install Ollama (if needed), start the daemon, and pull the GuardianPost model.
#
# Usage:
#   ./scripts/setup-ollama.sh              # uses LS_LLM_MODEL from backend/.env
#   ./scripts/setup-ollama.sh llama3.2:3b  # override model tag
#   OLLAMA_MODEL=llama3.2:3b ./scripts/setup-ollama.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/backend/.env"
RUN_DIR="$ROOT/.run"
OLLAMA_HOST="${LS_OLLAMA_BASE_URL:-http://127.0.0.1:11434}"
OLLAMA_HOST="${OLLAMA_HOST#http://}"
OLLAMA_HOST="${OLLAMA_HOST#https://}"
OLLAMA_PORT="${OLLAMA_HOST##*:}"
OLLAMA_ADDR="${OLLAMA_HOST%%:*}"

DEFAULT_MODEL="llama3.1:8b"
MODEL="${1:-${OLLAMA_MODEL:-}}"

read_env_model() {
  if [ -f "$ENV_FILE" ]; then
    local line
    line="$(grep -E '^LS_LLM_MODEL=' "$ENV_FILE" | tail -1 || true)"
    if [ -n "$line" ]; then
      echo "${line#LS_LLM_MODEL=}" | tr -d '"'"'"
      return
    fi
  fi
  echo "$DEFAULT_MODEL"
}

if [ -z "$MODEL" ]; then
  MODEL="$(read_env_model)"
fi

mkdir -p "$RUN_DIR"

log() { echo "==> $*"; }

install_ollama() {
  if command -v ollama >/dev/null 2>&1; then
    log "Ollama already installed: $(command -v ollama) ($(ollama --version 2>/dev/null || echo unknown))"
    return 0
  fi

  log "Ollama not found — installing via https://ollama.com/install.sh"
  if ! command -v curl >/dev/null 2>&1; then
    echo "ERROR: curl is required to install Ollama." >&2
    exit 1
  fi

  curl -fsSL https://ollama.com/install.sh | sh

  if ! command -v ollama >/dev/null 2>&1; then
    # install.sh often places binary in ~/.local/bin
    export PATH="$HOME/.local/bin:$PATH"
  fi

  if ! command -v ollama >/dev/null 2>&1; then
    echo "ERROR: Ollama install finished but 'ollama' is not on PATH." >&2
    echo "Add ~/.local/bin to PATH and re-run this script." >&2
    exit 1
  fi
}

ollama_api_up() {
  curl -sf "http://${OLLAMA_ADDR}:${OLLAMA_PORT}/api/tags" >/dev/null 2>&1
}

start_ollama() {
  if ollama_api_up; then
    log "Ollama API already running at http://${OLLAMA_ADDR}:${OLLAMA_PORT}"
    return 0
  fi

  log "Starting Ollama daemon…"
  nohup ollama serve > "$RUN_DIR/ollama.log" 2>&1 &
  echo $! > "$RUN_DIR/ollama.pid"

  for i in $(seq 1 30); do
    if ollama_api_up; then
      log "Ollama ready (pid $(cat "$RUN_DIR/ollama.pid"))"
      return 0
    fi
    sleep 1
  done

  echo "ERROR: Ollama did not become ready within 30s. See $RUN_DIR/ollama.log" >&2
  tail -20 "$RUN_DIR/ollama.log" 2>/dev/null || true
  exit 1
}

model_present() {
  ollama list 2>/dev/null | awk 'NR>1 {print $1}' | grep -Fxq "$MODEL"
}

pull_model() {
  if model_present; then
    log "Model '$MODEL' already present"
    return 0
  fi

  log "Pulling model '$MODEL' (this may take several minutes)…"
  ollama pull "$MODEL"
  log "Pull complete."
}

verify_model() {
  if ! model_present; then
    echo "ERROR: Model '$MODEL' not listed after pull." >&2
    ollama list || true
    exit 1
  fi

  log "Smoke test — running a tiny prompt…"
  ollama run "$MODEL" "Reply with exactly: ok" --nowordwrap 2>/dev/null | head -3 || true
}

main() {
  log "GuardianPost Ollama setup"
  log "Target model: $MODEL"
  install_ollama
  start_ollama
  pull_model
  verify_model
  echo ""
  echo "Ollama is ready."
  echo "  API:   http://${OLLAMA_ADDR}:${OLLAMA_PORT}"
  echo "  Model: $MODEL"
  echo "  Log:   $RUN_DIR/ollama.log"
  echo ""
  echo "Ensure backend/.env has:"
  echo "  LS_ENABLE_LLM=true"
  echo "  LS_LLM_PROVIDER=hybrid"
  echo "  LS_LLM_MODEL=$MODEL"
  echo "  LS_OLLAMA_BASE_URL=http://${OLLAMA_ADDR}:${OLLAMA_PORT}"
}

main "$@"
