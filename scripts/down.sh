#!/usr/bin/env bash
# Derruba tudo que o ./scripts/up.sh desta cópia iniciou: front, worker, API e o Postgres
# da cópia. Não toca em outras cópias. Os dados do banco ficam no volume da cópia;
# para apagá-los também: ./scripts/down.sh --apagar-dados
set -euo pipefail
source "$(dirname "$0")/lib/comum.sh"
cd "$ROOT"

log "Balcão: derrubando a cópia $ROOT ($COMPOSE_PROJECT_NAME)"
for proc in web worker api; do parar_processo "$proc"; done

if command -v docker >/dev/null && docker info >/dev/null 2>&1; then
  if [ "${1:-}" = "--apagar-dados" ]; then
    "${COMPOSE[@]}" down -v > /dev/null 2>&1 || true
    log "  Postgres removido, com o volume de dados"
  else
    "${COMPOSE[@]}" down > /dev/null 2>&1 || true
    log "  Postgres parado (dados mantidos no volume da cópia)"
  fi
else
  erro "Docker não respondeu; o container do Postgres pode ter ficado no ar."
fi
log "Pronto."
