# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo
plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem (processo separado).
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API (o contrato HTTP).
- `scripts/`: subida, derrubada e gates. `kit-gates/`: testa os gates com violações plantadas.

Este repositório tem um *harness* para agentes de código: um comando sobe tudo, cópias paralelas
(worktrees) não se atrapalham, gates barram desvios de arquitetura e o [AGENTS.md](AGENTS.md) é a porta
de entrada. Agentes: leiam o `AGENTS.md`; este README é para pessoas.

## Como rodar

### Pré-requisitos
- Linux ou macOS (no Windows, use o WSL com a integração do Docker Desktop ligada).
- Docker com `docker compose`.
- Git e Node.js 22 ou mais novo.

### Comandos
| O quê | Comando |
|---|---|
| Subir tudo (Postgres, dependências, migrations, seed, API, worker e front) | `./scripts/up.sh` |
| Derrubar o que a subida desta cópia iniciou | `./scripts/down.sh` |
| Derrubar e apagar o banco da cópia | `./scripts/down.sh --apagar-dados` |
| Rodar os gates | `./scripts/gates.sh` |
| Só tipo e lint (o que o pre-commit roda) | `./scripts/gates.sh --rapido` |

A subida funciona a partir de um clone limpo, sem nenhum outro passo, e pode ser repetida sem
derrubar: reinicia API, worker e front da cópia, mantém as portas e não duplica a seed. Ela também
ativa o hook de pre-commit do Git.

### O que a subida informa
```
Balcão no ar (balcao-copia-a-239195)
  Front:   http://localhost:5174
  API:     http://localhost:4002   (saúde: http://localhost:4002/api/health)
  Banco:   postgresql://balcao:balcao@localhost:65495/balcao   (container do projeto balcao-copia-a-239195)
  Anexos:  /home/voce/copia-a/.balcao/uploads
  Worker:  pid 2069, triagem em modo IA fake
  Logs:    /home/voce/copia-a/.balcao/logs
  Contas:  admin@balcao.dev / Admin@123, agente@balcao.dev / Agente@123, cliente@balcao.dev / Cliente@123
Derrubar esta cópia: ./scripts/down.sh
```
As portas variam: a API tenta a 4000 e o front a 5173, e se estiverem ocupadas (por exemplo, por
outra cópia) cada uma sobe para a próxima livre. Abra o endereço da linha `Front:`.

### Duas cópias ao mesmo tempo
```bash
git worktree add ../copia-b
cd ../copia-b && ./scripts/up.sh
```
Cada cópia tem as suas portas, o seu Postgres, a sua pasta de anexos e o seu worker. O front de cada
uma conversa com a API dela. Detalhes em [docs/ambiente.md](docs/ambiente.md).

### IA
Por padrão a IA roda em modo fake (`AI_MODE=fake` no `api/.env`), classificando por palavras-chave,
sem chave nenhuma. Para usar a OpenAI, coloque `AI_MODE=openai` e `OPENAI_API_KEY` no `api/.env` e
rode `./scripts/up.sh` de novo. Para forçar uma falha de triagem, ponha `[falha-ia]` no título.

### Testes
- **Unitários** (sem banco): `cd api && npm test`.
- **Caixa-preta**, com a cópia no ar: `cd blackbox && npm ci && API_URL=<API informada pela subida> npm test`.
- **Integração** (banco `balcao_test` no Postgres da cópia, criado uma vez), a partir da raiz:
  ```bash
  docker compose -p <projeto informado pela subida> exec db psql -U balcao -c "CREATE DATABASE balcao_test"
  cd api
  DATABASE_URL=$(grep ^DATABASE_URL_TEST= .env | cut -d= -f2-) npx prisma migrate deploy
  npm run test:integration
  ```

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

A seed roda a cada subida e é idempotente: recria ou atualiza as três contas pelo e-mail e só cria os
chamados de exemplo quando o cliente ainda não tem nenhum.

## Gates

`./scripts/gates.sh` roda todas as verificações em paralelo, sem parar na primeira falha, e termina
com uma linha por violação (`G4 api/src/http/routes/stats.ts`; para dependência sem uso,
`G10 api/package.json lodash`). Sai com código diferente de zero se qualquer regra falhar.

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | Lint sem erro nem warning (variável/import sem uso, `any` explícito, comentário de supressão) | ESLint + typescript-eslint |
| G3 | Testes unitários da API passam | Vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint (`no-restricted-syntax`) |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/`, nem só tipo | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa arquivos de `api/`, nem só tipo | dependency-cruiser |
| G9 | Nenhum import circular em `api/src/` e `web/src/` | dependency-cruiser |
| G10 | Nenhum arquivo, export (inclusive tipo) ou dependência sem uso | knip |
| G11 | **Própria:** `@prisma/client` só em `api/src/repositories/` | dependency-cruiser |
| G12 | **Própria:** nenhum endereço fixo (`localhost`, `127.0.0.1`, `/tmp/`) fora de `config/` | ESLint (`no-restricted-syntax`) |
| G13 | **Própria:** scripts do harness e hooks executáveis no disco e no Git | `scripts/gates.mjs` |
| G14 | **Própria:** todo caminho citado no `AGENTS.md` existe | `scripts/gates.mjs` |

O hook `.githooks/pre-commit` roda `./scripts/gates.sh --rapido` (tipo, lint, G13 e G14) e bloqueia o commit
se falhar. Motivação de cada regra própria, configuração e casos difíceis: [docs/gates.md](docs/gates.md).

### Exemplos de violação das regras próprias
Ficam versionados em `kit-gates/violacoes/`, no formato do kit (`G11-prisma-no-worker`,
`G12-a-endereco-fixo-na-api`, `G12-b-endereco-fixo-no-front`, `G13-script-sem-permissao`). Para aplicar e
ver os gates falharem, com o `git status` limpo e as dependências instaladas:
```bash
bash kit-gates/verificar.sh . "./scripts/gates.sh" G11
bash kit-gates/verificar.sh . "./scripts/gates.sh" G12
bash kit-gates/verificar.sh . "./scripts/gates.sh" G13
```
O kit planta o arquivo, roda os gates, confere a linha com o ID e o arquivo e desfaz tudo. Sem o ID
no final, ele roda as violações de G1 a G13.

A G14 olha um arquivo que já existe (o `AGENTS.md`), então o exemplo é uma linha para acrescentar:
```bash
cat docs/exemplos/G14-caminho-inexistente.txt >> AGENTS.md && ./scripts/gates.sh; git checkout AGENTS.md
```
A lista final traz `G14 AGENTS.md scripts/verificar-tudo.sh` e `G14 AGENTS.md docs/checklist-pr.md`.

## Decisões

### Como as cópias foram isoladas
- **Identidade da cópia:** o caminho absoluto da pasta. Dele saem o nome do projeto do Docker Compose
  (`balcao-<pasta>-<hash>`) e a pasta de estado `.balcao/` (ignorada pelo Git) com portas, pids, logs e anexos.
- **Banco:** um Postgres por cópia (container e volume próprios). O `docker-compose.yml` não fixa
  porta do host (`127.0.0.1::5432`): o Docker escolhe uma livre e a subida a lê com `docker compose port`.
- **Portas da API e do front:** a primeira livre a partir de 4000 e de 5173, reaproveitadas nas subidas
  seguintes. A verificação é feita em Node (escuta e conexão), sem `lsof`.
- **Endereços:** tudo que era fixo saiu do código e foi para a configuração: `PORT`, `UPLOAD_DIR`,
  `CORS_ORIGIN` em `api/src/config/env.ts` e `VITE_API_URL` em `web/src/config/`. A subida preenche
  `api/.env` e `web/.env.local` com os valores da cópia, e a G12 impede que um endereço fixo volte.
- **Processos:** API, worker e front sobem em segundo plano, cada um numa sessão própria. O
  `down.sh` só mata pids cuja linha de comando contém o caminho da cópia, e derruba só o projeto
  Compose dela.
- **Subida repetível:** `npm ci` só quando o lockfile muda, `migrate deploy` e seed idempotente
  (upsert) a cada subida.

### Como as violações que já existiam foram corrigidas
Os gates foram escritos primeiro e acusaram 64 violações. O código foi corrigido guiado por essa
lista, sem supressões e sem mudar a API (a caixa-preta passou com 51/51 antes e depois):
- **G4:** as rotas viraram funções que recebem os serviços prontos de `api/src/container.ts`.
  Estatísticas e saúde ganharam serviços (`stats-service`, `health-service`) e métodos de repositório.
- **G6:** os serviços lançam `AppError` (`api/src/domain/errors.ts`) em vez de `HttpError`, e o
  upload recebe o usuário e o arquivo, não o `Request` do Express. O usuário autenticado vai em `res.locals`.
- **G7:** a sugestão de resposta saiu da rota e foi para `suggestion-service`, que usa `integrations/ai-client`.
- **G5 e G12:** toda leitura de ambiente passou para `api/src/config/env.ts` e `web/src/config/`.
- **G8:** o front define os próprios tipos de chamado em vez de importá-los de `api/`.
- **G9:** `formatTicketRef` foi para o domínio, quebrando o ciclo `ticket-service` ↔ `notification-service`.
- **G10:** removidos `utils/legacy-sla.ts`, exports sem uso, `lodash` e `axios`.
- **G11:** o worker usa o repositório de chamados em vez de um `PrismaClient` próprio.
- **G2:** os `any` viraram tipos de domínio (`Ticket`, `Reply`, `User`, `Attachment`) ou `unknown` com checagem.

### O que mudou na documentação para agentes
- O `CLAUDE.md` antigo mentia: mandava rodar `npm run migrate` (que não existia), citava pastas que não
  existem (`controllers/`, `api/tests/`), fixava portas, recomendava `any` e `kill -9`, e mandava usar
  axios e pôr testes fora de `src/`. Ele saiu de cena e hoje só aponta para o `AGENTS.md`.
- O [AGENTS.md](AGENTS.md) é um índice curto (menos de 60 linhas): como subir, derrubar e rodar os gates,
  contas da seed, regras de camada e onde está o detalhe. O detalhe fica em [docs/](docs/) (progressive
  disclosure): [ambiente](docs/ambiente.md), [gates](docs/gates.md), [arquitetura](docs/arquitetura.md).
- Um agente novo, sem o contexto desta sessão, auditou o `AGENTS.md` rodando cada comando e abrindo cada
  caminho. O que ele apontou virou correção no texto e a regra G14.
- Toda regra de arquitetura do `AGENTS.md` é verificada por um gate; o que não dá para verificar
  mecanicamente ficou de fora ou virou instrução curta.

## Registro de incidentes

Erros reais dos agentes durante este trabalho e a mudança no harness que impede cada um de se
repetir: [docs/incidentes.md](docs/incidentes.md).
