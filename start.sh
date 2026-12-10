#!/usr/bin/env bash
# Start inkboard (if needed) and open it in the browser.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"
export PATH="$HOME/.local/bin:$HOME/.local/node/bin:$PATH"

PORT="${PORT:-4780}"
URL="http://127.0.0.1:${PORT}"
LOG="${XDG_STATE_HOME:-$HOME/.local/state}/inkboard/server.log"
mkdir -p "$(dirname "$LOG")"

if ! curl -sf "$URL/api/health" >/dev/null 2>&1; then
  nohup node server.mjs >>"$LOG" 2>&1 &
  for _ in $(seq 1 60); do
    if curl -sf "$URL/api/health" >/dev/null 2>&1; then break; fi
    sleep 0.15
  done
fi

xdg-open "$URL" >/dev/null 2>&1 || true
