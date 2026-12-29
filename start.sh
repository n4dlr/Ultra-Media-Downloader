#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$ROOT_DIR/web"
BIN_DIR="$WEB_DIR/bin"
export PATH="$BIN_DIR:$PATH"

PORT="${PORT:-3000}"
HOST="${HOST:-127.0.0.1}"
URL="http://${HOST}:${PORT}"

if ! command -v node >/dev/null 2>&1; then
  echo "[XƏTA] Node.js tapılmadı. Əvvəlcə ./setup.sh işə salın."
  exit 1
fi

echo "=== YouTube to MP3/MP4 & Playlist Installer ==="
echo "Server ünvanı: $URL"
echo "Dayandırmaq üçün: Ctrl+C"
echo ""

if [ "${NO_OPEN:-0}" != "1" ]; then
  (
    sleep 1
    if command -v xdg-open >/dev/null 2>&1; then
      xdg-open "$URL" >/dev/null 2>&1 || true
    elif command -v open >/dev/null 2>&1; then
      open "$URL" >/dev/null 2>&1 || true
    fi
  ) &
fi

cd "$WEB_DIR"
exec env PORT="$PORT" HOST="$HOST" node server.js
