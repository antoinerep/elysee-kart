#!/usr/bin/env bash
# Élysée Kart — build + lancement rapide sur macOS.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d node_modules ]; then
  echo "▶ npm install…"
  npm install
fi

echo "▶ npm run build…"
npm run build

URL="http://127.0.0.1:4173"
echo "▶ Élysée Kart sur $URL (Ctrl+C pour arrêter)"
( sleep 1.5 && open "$URL" ) &
exec npx vite preview --host 127.0.0.1 --port 4173 --strictPort
