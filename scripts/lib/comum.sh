#!/usr/bin/env bash
# Identidade e caminhos da cópia do Balcão (clone ou worktree). Usado por up.sh e down.sh.
# Cada cópia é identificada pelo caminho absoluto da pasta: nome do projeto do Docker
# Compose, portas, pids, logs e anexos ficam separados por cópia.

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
STATE="$ROOT/.balcao"
PIDS="$STATE/pids"
LOGS="$STATE/logs"
UPLOADS="$STATE/uploads"
PORTS_FILE="$STATE/portas"

SLUG=$(basename "$ROOT" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '-' | sed 's/--*/-/g; s/^-//; s/-$//' | cut -c1-30)
HASH=$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1)
export COMPOSE_PROJECT_NAME="balcao-${SLUG:-copia}-${HASH: -6}"
COMPOSE=(docker compose -f "$ROOT/docker-compose.yml" -p "$COMPOSE_PROJECT_NAME")

ambiente() { node "$ROOT/scripts/lib/ambiente.mjs" "$@"; }

log() { printf '%s\n' "$*"; }
erro() { printf 'ERRO: %s\n' "$*" >&2; }

# Encerra o processo e os filhos dele, só se ainda for um processo desta cópia.
parar_processo() {
  local nome=$1 arquivo="$PIDS/$1.pid" pid
  [ -f "$arquivo" ] || return 0
  pid=$(cat "$arquivo")
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && ps -o args= -p "$pid" 2>/dev/null | grep -qF "$ROOT"; then
    local alvos filhos
    alvos="$pid"
    filhos=$(pgrep -P "$pid" 2>/dev/null || true)
    while [ -n "$filhos" ]; do
      alvos="$alvos $filhos"
      filhos=$(for f in $filhos; do pgrep -P "$f" 2>/dev/null || true; done)
    done
    # shellcheck disable=SC2086
    kill $alvos 2>/dev/null || true
    for _ in $(seq 1 50); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.1
    done
    # shellcheck disable=SC2086
    kill -9 $alvos 2>/dev/null || true
    log "  $nome parado (pid $pid)"
  fi
  rm -f "$arquivo"
}
