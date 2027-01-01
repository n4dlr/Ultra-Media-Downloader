#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$ROOT_DIR/web"
BIN_DIR="$WEB_DIR/bin"
export PATH="$BIN_DIR:$PATH"

echo "=== Ultra Media Downloader — Setup ==="

MISSING=0

if command -v node >/dev/null 2>&1; then
  NODE_VER="$(node -v)"
  NODE_MAJOR="$(echo "$NODE_VER" | sed -E 's/^v([0-9]+).*/\1/')"
  if [ "${NODE_MAJOR:-0}" -ge 18 ]; then
    echo "[OK] Node.js $NODE_VER"
  else
    echo "[XƏTA] Node.js 18+ lazımdır (hazırda: $NODE_VER)"
    MISSING=1
  fi
else
  echo "[YOXDUR] Node.js 18+ tapılmadı."
  echo "  Ubuntu/Debian: sudo apt install nodejs"
  echo "  macOS:         brew install node"
  MISSING=1
fi

if command -v yt-dlp >/dev/null 2>&1; then
  YT_VER="$(yt-dlp --version)"
  YT_YEAR="$(echo "$YT_VER" | cut -d. -f1)"
  echo "[OK] yt-dlp $YT_VER"
  if [ "${YT_YEAR:-0}" -lt 2025 ] 2>/dev/null; then
    echo "[DİQQƏT] Sistem yt-dlp versiyası köhnədir ($YT_VER). YouTube playlistlərini boş qaytara bilər."
    if [ -t 0 ] && command -v curl >/dev/null 2>&1; then
      read -r -p "Yeni standalone yt-dlp endirilsin (web/bin/yt-dlp)? [y/N]: " ANS
      if [[ "$ANS" =~ ^[Yy]$ ]]; then
        mkdir -p "$BIN_DIR"
        OS="$(uname -s)"
        case "$OS" in
          Linux)  URL="https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux" ;;
          Darwin) URL="https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos" ;;
          *)      URL="" ;;
        esac
        if [ -n "$URL" ]; then
          curl -fL "$URL" -o "$BIN_DIR/yt-dlp"
          chmod +x "$BIN_DIR/yt-dlp"
          echo "[OK] Yeni yt-dlp endirildi: $("$BIN_DIR/yt-dlp" --version)"
        fi
      fi
    fi
  fi
else
  echo "[YOXDUR] yt-dlp tapılmadı."
  if [ -t 0 ] && command -v curl >/dev/null 2>&1; then
    read -r -p "Python tələb etməyən standalone yt-dlp endirilsin? [y/N]: " ANS
    if [[ "$ANS" =~ ^[Yy]$ ]]; then
      mkdir -p "$BIN_DIR"
      OS="$(uname -s)"
      case "$OS" in
        Linux)  URL="https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux" ;;
        Darwin) URL="https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos" ;;
        *)      URL="" ;;
      esac
      if [ -n "$URL" ]; then
        echo "Endirilir: $URL"
        curl -fL "$URL" -o "$BIN_DIR/yt-dlp"
        chmod +x "$BIN_DIR/yt-dlp"
        echo "[OK] yt-dlp endirildi: $BIN_DIR/yt-dlp"
      else
        echo "[XƏTA] Bu OS üçün avtomatik endirmə dəstəklənmir ($OS)."
        MISSING=1
      fi
    else
      MISSING=1
    fi
  else
    echo "  Ubuntu/Debian: sudo apt install yt-dlp   (və ya standalone: https://github.com/yt-dlp/yt-dlp/releases)"
    echo "  macOS:         brew install yt-dlp"
    MISSING=1
  fi
fi

if command -v ffmpeg >/dev/null 2>&1; then
  FF_LINE="$(ffmpeg -version | head -n 1)"
  echo "[OK] $FF_LINE"
else
  echo "[YOXDUR] ffmpeg tapılmadı (MP3/WAV və 1080p+ birləşdirmə üçün lazımdır)."
  echo "  Ubuntu/Debian: sudo apt install ffmpeg"
  echo "  macOS:         brew install ffmpeg"
  MISSING=1
fi

if command -v ffprobe >/dev/null 2>&1; then
  echo "[OK] $(ffprobe -version | head -n 1)"
else
  echo "[YOXDUR] ffprobe tapılmadı (media yoxlaması və WhatsApp çevirmələri üçün lazımdır)."
  echo "  Ubuntu/Debian: sudo apt install ffmpeg"
  echo "  macOS:         brew install ffmpeg"
  MISSING=1
fi

if command -v gallery-dl >/dev/null 2>&1; then
  GDL_VER="$(gallery-dl --version 2>/dev/null || echo 'ok')"
  echo "[OK] gallery-dl $GDL_VER"
else
  echo "[YOXDUR] gallery-dl tapılmadı (DP, highlight, repost və Instagram/TikTok siyahıları üçün lazımdır)."
  if [ -t 0 ] && command -v pip3 >/dev/null 2>&1; then
    read -r -p "gallery-dl pip3 ilə quraşdırılsın? [y/N]: " ANS
    if [[ "$ANS" =~ ^[Yy]$ ]]; then
      pip3 install --user gallery-dl
      echo "[OK] gallery-dl quraşdırıldı."
    else
      MISSING=1
    fi
  else
    echo "  Quraşdırmaq üçün: pip3 install -U gallery-dl"
    MISSING=1
  fi
fi

echo ""
echo "Web testləri işə salınır..."
(cd "$WEB_DIR" && npm test)

echo ""
if [ "$MISSING" -eq 0 ]; then
  echo "Setup hazırdır! Başlatmaq üçün: ./start.sh"
else
  echo "Yuxarıdakı çatışmayan proqramları quraşdırıb sonra ./start.sh işə salın."
  exit 1
fi
