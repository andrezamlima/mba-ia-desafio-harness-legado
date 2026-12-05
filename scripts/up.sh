#!/usr/bin/env bash
# Sobe o Balcão inteiro desta cópia (clone ou worktree): Postgres próprio, dependências,
# migrations, seed, API, worker de triagem e front. Pode rodar de novo sem derrubar antes:
# reinicia API, worker e front da cópia e mantém as portas. Derrubar: ./scripts/down.sh
set -euo pipefail
source "$(dirname "$0")/lib/comum.sh"
cd "$ROOT"

for bin in docker node npm git; do
  command -v "$bin" >/dev/null || { erro "'$bin' não encontrado no PATH."; exit 1; }
done
docker info >/dev/null 2>&1 || { erro "o Docker não está respondendo. Inicie o Docker e rode de novo."; exit 1; }

mkdir -p "$PIDS" "$LOGS" "$UPLOADS"

log "Balcão: subindo a cópia $ROOT"
log "  projeto Docker: $COMPOSE_PROJECT_NAME"

# 1. Hook de pre-commit (gates de tipo e lint) ativo neste clone
git config core.hooksPath .githooks

# 2. Dependências: npm ci só quando o lockfile mudou (respeita o package-lock como está)
instalar() {
  local pasta=$1 marca="$1/node_modules/.balcao-lock" atual
  atual=$(cksum < "$pasta/package-lock.json")
  if [ ! -f "$marca" ] || [ "$(cat "$marca")" != "$atual" ]; then
    log "  instalando dependências de $pasta/ (npm ci)..."
    (cd "$pasta" && npm ci --no-audit --no-fund --loglevel=error > "$LOGS/npm-$pasta.log" 2>&1) \
      || { erro "npm ci falhou em $pasta/. Veja $LOGS/npm-$pasta.log"; exit 1; }
    echo "$atual" > "$marca"
  fi
}
instalar api
instalar web

# 3. Para o que esta cópia já tinha no ar (subida repetida)
for proc in web worker api; do parar_processo "$proc"; done

# 4. Postgres da cópia (porta do host escolhida pelo Docker)
log "  subindo o Postgres..."
"${COMPOSE[@]}" up -d --wait > "$LOGS/docker.log" 2>&1 \
  || { erro "o Postgres não subiu. Veja $LOGS/docker.log"; exit 1; }
DB_PORT=$("${COMPOSE[@]}" port db 5432 | tail -1 | sed 's/.*://')
[ -n "$DB_PORT" ] || { erro "não consegui descobrir a porta do Postgres."; exit 1; }
DATABASE_URL="postgresql://balcao:balcao@localhost:$DB_PORT/balcao"

# 5. Portas da API e do front: as mesmas da última subida, se ainda livres
API_PORT=""
WEB_PORT=""
[ -f "$PORTS_FILE" ] && source "$PORTS_FILE"
if [ -z "$API_PORT" ] || ambiente porta-ocupada "$API_PORT"; then
  API_PORT=$(ambiente porta-livre 4000)
fi
if [ -z "$WEB_PORT" ] || [ "$WEB_PORT" = "$API_PORT" ] || ambiente porta-ocupada "$WEB_PORT"; then
  WEB_PORT=$(ambiente porta-livre 5173 "$API_PORT")
fi
printf 'API_PORT=%s\nWEB_PORT=%s\n' "$API_PORT" "$WEB_PORT" > "$PORTS_FILE"
API_URL="http://localhost:$API_PORT"
WEB_URL="http://localhost:$WEB_PORT"

# 6. Configuração da cópia: api/.env (a partir do .env.example) e web/.env.local
[ -f api/.env ] || cp api/.env.example api/.env
ambiente definir-env api/.env \
  "DATABASE_URL=$DATABASE_URL" \
  "DATABASE_URL_TEST=postgresql://balcao:balcao@localhost:$DB_PORT/balcao_test" \
  "PORT=$API_PORT" \
  "UPLOAD_DIR=$UPLOADS" \
  "CORS_ORIGIN=$WEB_URL,http://127.0.0.1:$WEB_PORT"
ambiente definir-env web/.env.local "VITE_API_URL=$API_URL"

# 7. Banco: client do Prisma, migrations e seed (idempotente)
log "  migrations e seed..."
(
  cd api
  npx prisma generate > "$LOGS/prisma.log" 2>&1
  npx prisma migrate deploy >> "$LOGS/prisma.log" 2>&1
  node --env-file=.env --import tsx prisma/seed.ts >> "$LOGS/prisma.log" 2>&1
) || { erro "migrations ou seed falharam. Veja $LOGS/prisma.log"; exit 1; }

# 8. API, worker e front em segundo plano, com o caminho absoluto da cópia na linha de
#    comando (o down.sh só mata processos que tenham esse caminho)
#    comando. Cada processo roda numa sessão própria (setsid), sem prender o terminal.
iniciar() {
  local nome=$1 pasta=$2
  shift 2
  : > "$LOGS/$nome.log"
  ambiente iniciar "$PIDS/$nome.pid" "$LOGS/$nome.log" "$ROOT/$pasta" -- "$@"
}
iniciar api api node --env-file="$ROOT/api/.env" --import tsx "$ROOT/api/src/main.ts"
iniciar worker api node --env-file="$ROOT/api/.env" --import tsx "$ROOT/api/src/jobs/triage-worker.ts"
export VITE_API_URL="$API_URL"
iniciar web web node "$ROOT/web/node_modules/vite/bin/vite.js" --port "$WEB_PORT" --strictPort

log "  esperando API, worker e front responderem..."
ambiente esperar-http "$API_URL/api/health" 90 || { erro "a API não respondeu. Veja $LOGS/api.log"; exit 1; }
ambiente esperar-http "$WEB_URL" 90 || { erro "o front não respondeu. Veja $LOGS/web.log"; exit 1; }
for _ in $(seq 1 60); do
  grep -q 'worker de triagem rodando' "$LOGS/worker.log" 2>/dev/null && break
  sleep 0.5
done
kill -0 "$(cat "$PIDS/worker.pid")" 2>/dev/null && grep -q 'worker de triagem rodando' "$LOGS/worker.log" \
  || { erro "o worker não subiu. Veja $LOGS/worker.log"; exit 1; }

cat <<EOF

Balcão no ar ($COMPOSE_PROJECT_NAME)
  Front:   $WEB_URL
  API:     $API_URL   (saúde: $API_URL/api/health)
  Banco:   $DATABASE_URL   (container do projeto $COMPOSE_PROJECT_NAME)
  Anexos:  $UPLOADS
  Worker:  pid $(cat "$PIDS/worker.pid"), triagem em modo IA $(grep -E '^AI_MODE=' api/.env | cut -d= -f2)
  Logs:    $LOGS
  Contas:  admin@balcao.dev / Admin@123, agente@balcao.dev / Agente@123, cliente@balcao.dev / Cliente@123
Derrubar esta cópia: ./scripts/down.sh
EOF
