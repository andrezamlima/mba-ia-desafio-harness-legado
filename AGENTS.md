# AGENTS.md: Balcão

Central de chamados: API Express + Prisma (`api/`), worker de triagem (`api/src/jobs/triage-worker.ts`),
front React + Vite (`web/`), suíte caixa-preta (`blackbox/`). Responda em português.

## Ambiente (Linux ou macOS; no Windows, WSL)
- Subir a cópia: `./scripts/up.sh`. Instala dependências, sobe o Postgres da cópia, migra, roda a seed
  e sobe API, worker e front. Pode rodar de novo sem derrubar (reinicia API, worker e front; banco e
  dados ficam). No fim, imprime endereços, banco e anexos. O `README.md` é para pessoas; agentes seguem este arquivo.
- Derrubar a cópia: `./scripts/down.sh` (com `--apagar-dados`, apaga também o banco).
- Cada clone ou worktree é isolado: portas livres, Postgres, anexos e pids próprios em `.balcao/`.
  Não fixe portas nem endereços; leia os da saída do `./scripts/up.sh` ou de `.balcao/portas`.
- Logs: `.balcao/logs/` (api.log, worker.log, web.log, prisma.log). Detalhes: `docs/ambiente.md`.
- Contas da seed (a seed é idempotente):
  admin `admin@balcao.dev` / `Admin@123`; atendente `agente@balcao.dev` / `Agente@123`;
  cliente `cliente@balcao.dev` / `Cliente@123`.

## Gates (rode antes de dizer que terminou)
- `./scripts/gates.sh` roda tudo, sem parar na primeira falha. Ao final, uma linha por violação: `G4 api/src/...`.
- `./scripts/gates.sh --rapido` roda tipo, lint, G13 e G14 (é o que o hook de pre-commit
  roda; o `./scripts/up.sh` ativa o hook).
- Regras G1 a G14, ferramentas e como corrigir cada uma: `docs/gates.md`.
- Proibido esconder violação: nada de `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`,
  `any` explícito nem arquivo excluído das ferramentas. Corrija o código.
- Testar os gates contra violações plantadas: `bash kit-gates/verificar.sh . "./scripts/gates.sh"`
  (acrescente um ID, ex.: `G11`, para rodar só essa regra; exige `git status` limpo).

## Camadas da API (detalhe: `docs/arquitetura.md`)
- `api/src/http/`: rotas, middlewares e erros HTTP. Fala só com serviços (recebe `services` de
  `api/src/container.ts`). Não importa `@prisma/client` nem `api/src/repositories/` (G4).
- `api/src/services/`: regras de negócio. Não importa `express`, `multer` nem `api/src/http/` (G6);
  erros com `AppError` de `api/src/domain/errors.ts`.
- `api/src/repositories/`: único lugar com `@prisma/client` (G11).
- `api/src/integrations/`: único lugar com `openai` (G7). A IA roda em modo fake por padrão (`AI_MODE=fake`).
- `api/src/config/env.ts`: único lugar com `process.env` (G5). No front: `web/src/config/` e `import.meta.env`.
- `api/src/jobs/triage-worker.ts` (processo separado) usa repositórios e `api/src/integrations/` direto.
- `web/` não importa nada da pasta `api/` da raiz, nem tipo (G8); `web/src/api/` é o cliente HTTP do front.
- Endereços fixos (localhost, portas, /tmp) só em `api/src/config/` e `web/src/config/` (G12).
- Teste unitário fica ao lado do código: `api/src/**/*.test.ts` (rodam sem banco: `cd api && npm test`).

## Verificar comportamento
- A API HTTP é contrato: rotas, corpos, status e códigos de erro não mudam.
- Caixa-preta contra a sua cópia: `cd blackbox && npm ci && API_URL=<API do up.sh> npm test`,
  trocando `<API do up.sh>` pela linha `API:` que o `./scripts/up.sh` imprimiu (ex.: `http://localhost:4001`).
- Triagem com falha proposital: título com `[falha-ia]`.

## Git
- Trabalhe numa branch. Commit pelo índice (`git add` e depois `git commit`), sem `git commit -- <caminhos>`:
  com caminhos, o Git commita o modo do disco e perde o `+x` do índice (`docs/incidentes.md`).
- Script novo em `scripts/` ou `.githooks/`: `chmod +x` e `git update-index --chmod=+x <arquivo>` (G13).
- Nunca commite `api/.env`, `web/.env.local` nem `.balcao/`.
- Todo caminho citado aqui precisa existir (G14).
- Erro de agente que o harness deveria ter evitado: registre em `docs/incidentes.md` e corrija o harness.
