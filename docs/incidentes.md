# Registro de incidentes

Erros reais dos agentes que trabalharam neste repositório. Para cada um: o que aconteceu, a mudança
no harness (gate, hook, script ou documento) que impede a repetição e o commit dessa mudança.

## 1. Script do harness commitado sem permissão de execução
- **Agente:** Claude Code (sessão principal), desenvolvendo no WSL sobre um disco do Windows (`/mnt/d`).
- **O que aconteceu:** `scripts/gates.sh` foi criado e commitado com modo `100644`. O disco do
  Windows não guarda o bit de execução (`core.fileMode=false`), então tudo parecia executável na
  máquina do agente. Num clone novo, `bash kit-gates/verificar.sh . "./scripts/gates.sh"` falhou
  nas 19 violações com código 126 (`Permission denied`), e o resultado do kit não valeu.
- **Mudança no harness:** o bit `+x` foi gravado no índice (`git update-index --chmod=+x`) e foi criado
  o gate **G13**, que confere se `scripts/*.sh` e `.githooks/*` são executáveis no disco e no índice.
- **Commit:** `b00f257`

## 2. Commit com pathspec descartou o modo que estava no índice
- **Agente:** Claude Code (sessão principal), logo depois do incidente 1.
- **O que aconteceu:** para corrigir o incidente 1, o agente rodou `git update-index --chmod=+x` e
  commitou com `git commit -m ... -- scripts/gates.mjs scripts/gates.sh`. Com caminhos, o Git monta o
  commit a partir do disco, e com `core.fileMode=false` mantém o modo antigo (`100644`). O índice
  dizia `100755`, mas o commit saiu sem `+x`, e o kit falhou de novo com código 126 no clone novo.
- **Mudança no harness:** o hook `.githooks/pre-commit` (ativado pelo `./scripts/up.sh`) roda os
  gates rápidos, incluindo o G13. Num commit com caminhos, o Git passa ao hook o índice temporário que
  vai de fato para o commit, e o G13 acusa `sem permissão de execução no Git`. Um teste reproduziu o
  cenário: o commit com caminhos foi bloqueado e o commit pelo índice passou. O `AGENTS.md` passou a dizer
  "commit pelo índice, sem `git commit -- <caminhos>`" e como dar `+x` a um script novo.
- **Commits:** `383f80c` (hook de pre-commit com G13) e `5f6819a` (regra no `AGENTS.md`)

## 3. A subida travava quem a chamava, e os processos morriam com a sessão
- **Agente:** Claude Code (sessão principal), testando o `./scripts/up.sh`.
- **O que aconteceu:** a primeira versão subia API, worker e front com `( cd ... && nohup cmd & )`.
  Duas falhas apareceram. (a) Rodando `./scripts/up.sh | tail`, o comando nunca terminava (o agente
  esperou mais de 10 minutos): o bash filho do `&` ficava vivo como pai do node e guardava uma cópia
  do pipe de saída. (b) Rodando sem pipe, a subida dizia "Balcão no ar", mas a API estava fora logo
  depois (`ECONNREFUSED`), porque os processos morriam junto com a sessão do terminal que os criou.
- **Mudança no harness:** os processos passaram a subir por `node scripts/lib/ambiente.mjs iniciar`,
  que usa `spawn` com `detached: true` (sessão própria, como o `setsid`), entrada em `/dev/null` e saída
  só no log da cópia. O pid gravado é o do próprio processo, e o `down.sh` confere que a linha de
  comando dele tem o caminho da cópia antes de matar.
- **Commit:** `383f80c`

## 4. AGENTS.md citava um arquivo que ainda não existia
- **Agente:** Claude Code (sessão principal) errou; um subagente novo, sem o contexto da sessão, achou o erro.
- **O que aconteceu:** o `AGENTS.md` foi commitado (`5f6819a`) mandando registrar incidentes em
  `docs/incidentes.md`, mas esse arquivo só seria criado depois. O subagente que auditou a
  documentação rodou cada comando e abriu cada caminho do `AGENTS.md`, achou o caminho inexistente e
  travou: não sabia se devia criar o arquivo ou se ele tinha sumido. O mesmo tipo de erro já existia
  no `CLAUDE.md` antigo (`npm run migrate`, `controllers/`, `api/tests/`). Na auditoria também
  apareceram citações vagas (`config/`, `up.sh` sem o caminho) e uma descrição errada do `--rapido`.
- **Mudança no harness:** gate **G14**, que lê cada trecho entre crases do `AGENTS.md` e falha se o
  caminho não existir. Ele roda no pre-commit, então o `AGENTS.md` não chega a ser commitado com
  caminho quebrado. O `AGENTS.md` foi corrigido: caminhos completos, `--rapido` descrito certo,
  "pasta `api/` da raiz" em vez de `api/`, e o worker entrou nas regras de camada.
- **Commit:** `dc69721`
