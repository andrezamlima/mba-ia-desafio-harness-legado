# Ambiente: subir, derrubar e isolar cópias

## Comandos
- `./scripts/up.sh` sobe a cópia inteira. Pode rodar de novo sem derrubar: reinicia API, worker e
  front, mantém portas e banco, e a seed não duplica nada.
- `./scripts/down.sh` derruba só o que o `up.sh` desta cópia iniciou. Com `--apagar-dados`,
  remove também o volume do Postgres da cópia.

Pré-requisitos: Linux ou macOS (no Windows, WSL), Docker com `docker compose`, Git e Node.js 22 ou
mais novo. Nada mais: portas, HTTP e `.env` são tratados em Node (`scripts/lib/ambiente.mjs`), sem
`lsof`, `curl` nem `sed -i`.

## O que o `up.sh` faz, em ordem
1. Ativa o hook de pre-commit: `git config core.hooksPath .githooks`.
2. `npm ci` em `api/` e `web/`, só quando o `package-lock.json` mudou (marca em `node_modules/.balcao-lock`).
   O `npm ci` respeita o lockfile como está, sem reescrever metadados.
3. Para API, worker e front desta cópia, se estiverem no ar (subida repetida).
4. Sobe o Postgres com `docker compose -p <projeto da cópia> up -d --wait`.
5. Escolhe as portas da API (a partir de 4000) e do front (a partir de 5173): reaproveita as de
   `.balcao/portas` se ainda estiverem livres. Pula portas ocupadas, inclusive as de outras cópias.
6. Escreve `api/.env` (a partir de `api/.env.example`, só se não existir) com `DATABASE_URL`,
   `DATABASE_URL_TEST`, `PORT`, `UPLOAD_DIR` e `CORS_ORIGIN` da cópia, e `web/.env.local` com `VITE_API_URL`.
7. `prisma generate`, `prisma migrate deploy` e a seed (idempotente).
8. Sobe API, worker e front em segundo plano, cada um numa sessão própria (`spawn` com `detached`),
   e espera `/api/health`, o front e a linha de início do worker.
9. Imprime front, API, banco, pasta de anexos, pid do worker, pasta de logs e contas da seed.

## Isolamento entre cópias (clones ou worktrees)

| Recurso | Como fica separado |
|---|---|
| Postgres | Nome de projeto do Compose derivado do caminho da pasta (`balcao-<pasta>-<hash>`): container e volume próprios. A porta do host é escolhida pelo Docker (`127.0.0.1::5432`) e lida com `docker compose port`. |
| Banco | O banco `balcao` dentro do Postgres da cópia. |
| API e front | Portas livres por cópia, guardadas em `.balcao/portas`. |
| Front → API | `VITE_API_URL` aponta para a API da própria cópia; `CORS_ORIGIN` aceita só o front da cópia (em `localhost` e em `127.0.0.1`). |
| Anexos | `UPLOAD_DIR=<cópia>/.balcao/uploads`. |
| Worker | Um processo por cópia, lendo o `api/.env` (e portanto o banco) da cópia. |
| Processos | pids em `.balcao/pids/`. O `down.sh` só mata um pid se a linha de comando dele tiver o caminho da cópia. |

## Problemas comuns
- **"o Docker não está respondendo"**: inicie o Docker (no Windows, o Docker Desktop com integração WSL).
- **API, front ou worker não sobe**: veja `.balcao/logs/api.log`, `web.log` ou `worker.log`.
- **Migrations ou seed falharam**: veja `.balcao/logs/prisma.log`.
- **Chamado parado em "Em triagem"**: o worker caiu. Veja `.balcao/logs/worker.log` e rode `./scripts/up.sh` de novo.
- **Quero começar com o banco vazio**: `./scripts/down.sh --apagar-dados` e depois `./scripts/up.sh`.
- **Testes de integração**: usam o banco `balcao_test` do Postgres da cópia (`DATABASE_URL_TEST`
  no `api/.env`). Para criar e migrar esse banco, veja o README.
