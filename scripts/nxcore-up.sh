#!/usr/bin/env bash
# Run on nxcore.
#   bash scripts/nxcore-up.sh          # default: full stack (PTT UI on WEB_PORT, usually :3010)
#   bash scripts/nxcore-up.sh signaling # only signaling (port 8787)
#
# From workstation:
#   ssh glyph@100.115.9.61 'bash /srv/ACOS/Apps/aerocaller/wt/scripts/nxcore-up.sh'
#   ssh glyph@100.115.9.61 'bash /srv/ACOS/Apps/aerocaller/wt/scripts/nxcore-up.sh signaling'
set -euo pipefail
ROOT="${ROOT:-/srv/ACOS/Apps/aerocaller/wt}"
cd "$ROOT"
echo "[nxcore-up] cwd: $(pwd)"

MODE="${1:-full}"
if [[ "$MODE" == "signaling" ]]; then
  COMPOSE_FILE="docker-compose.signaling.yml"
elif [[ "$MODE" == "full" ]]; then
  COMPOSE_FILE="docker-compose.yml"
else
  echo "[nxcore-up] Usage: $0 [full|signaling]  (default: full)" >&2
  exit 1
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "[nxcore-up] ERROR: $COMPOSE_FILE not found in $ROOT" >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  if [[ -f .env.nxcore.example ]]; then
    cp .env.nxcore.example .env
    echo "[nxcore-up] created .env from .env.nxcore.example"
  else
    echo "[nxcore-up] ERROR: no .env and no .env.nxcore.example" >&2
    exit 1
  fi
fi

# Load COMPOSE_PROJECT_NAME / WEB_PORT / SIGNALING_PORT for messages (optional)
set -a
# shellcheck disable=SC1091
[[ -f .env ]] && . ./.env
set +a

PC="${COMPOSE_PROJECT_NAME:-}"
COMPOSE=(docker compose)
[[ -n "$PC" ]] && COMPOSE+=(--project-name "$PC")
COMPOSE+=(-f "$COMPOSE_FILE" --env-file .env)

echo "[nxcore-up] mode=$MODE compose=$COMPOSE_FILE project=${PC:-default}"
echo "[nxcore-up] building & starting…"
"${COMPOSE[@]}" up -d --build

HP="${SIGNALING_PORT:-8787}"
PUB=$("${COMPOSE[@]}" port signaling 8787 2>/dev/null | rev | cut -d: -f1 | rev || true)
[[ -n "${PUB}" ]] && HP="${PUB}"

echo "[nxcore-up] waiting for /health on port ${HP}…"
for i in {1..60}; do
  if curl -sf "http://127.0.0.1:${HP}/health" | grep -q ok; then
    echo "[nxcore-up] health OK"
    break
  fi
  sleep 1
  if [[ "$i" -eq 60 ]]; then
    echo "[nxcore-up] ERROR: health check failed after 60s" >&2
    "${COMPOSE[@]}" logs --tail=120
    exit 1
  fi
done

"${COMPOSE[@]}" ps

WP="${WEB_PORT:-3010}"
echo
echo "[nxcore-up] Signaling (tailnet): ws://100.115.9.61:${HP}"
if [[ "$MODE" == "full" ]]; then
  echo "[nxcore-up] PTT UI (this app): http://100.115.9.61:${WP}/  (host :3000 may be a different Frontier HTML site)"
else
  echo "[nxcore-up] Signaling-only — start or rebuild the Next.js PTT container separately; use WEB_PORT=3010 (not :3000)."
fi
