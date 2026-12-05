#!/usr/bin/env bash
# Roda os gates do Balcão. Uso: ./scripts/gates.sh [--rapido]
# Detalhes das regras: docs/gates.md
set -u
cd "$(dirname "$0")/.." || exit 2
exec node scripts/gates.mjs "$@"
