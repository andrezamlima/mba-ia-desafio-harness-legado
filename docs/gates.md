# Gates do Balcão

`./scripts/gates.sh` roda todas as verificações em paralelo, **sem parar na primeira falha**, e
termina com a lista de violações: uma linha por violação, com o ID da regra e o arquivo (para
dependência sem uso, também o nome da dependência). Sai com código 1 se houver qualquer violação.

```
Violações (3):
G4 api/src/http/routes/stats.ts  # importa src/repositories/prisma.ts
G5 web/src/api/client.ts  # no-restricted-syntax
G10 api/package.json lodash  # dependência sem uso lodash
```

O texto depois de `#` é só o detalhe da ferramenta. `./scripts/gates.sh --rapido` roda só G1, G2,
G5, G12, G13 e G14 (tipo, lint, permissões e caminhos do AGENTS.md); é o que o hook `.githooks/pre-commit` roda antes de cada
commit. O orquestrador fica em `scripts/gates.mjs`.

## Regras

| ID | Invariante | Ferramenta | Configuração |
|---|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` | `api/tsconfig.json`, `web/tsconfig.json` |
| G2 | Lint sem erro e sem warning: variável/import sem uso, `any` explícito, comentário de supressão | ESLint + typescript-eslint (`--max-warnings 0`) | `api/eslint.config.mjs`, `web/eslint.config.mjs` |
| G3 | Testes unitários da API (`api/src/**/*.test.ts`) passam | Vitest | `api/vitest.config.mts` |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint `no-restricted-syntax` | `*/eslint.config.mjs` |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (nem só tipo) | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G8 | `web/` não importa arquivos de `api/` (nem só tipo) | dependency-cruiser | `web/.dependency-cruiser.cjs` |
| G9 | Nenhum import circular em `api/src/` e `web/src/` | dependency-cruiser | `*/.dependency-cruiser.cjs` |
| G10 | Nenhum arquivo, export (inclusive tipo) ou dependência sem uso em `api/` e `web/` | knip | `api/knip.json`, `web/knip.json` |
| G11 | **Própria.** `@prisma/client` só em `api/src/repositories/` | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G12 | **Própria.** Nenhum endereço fixo (`localhost`, `127.0.0.1`, `/tmp/`) em `api/src/` e `web/src/`, fora de `config/` | ESLint `no-restricted-syntax` | `*/eslint.config.mjs` |
| G13 | **Própria.** `scripts/*.sh` e `.githooks/*` executáveis no disco e no índice do Git | `scripts/gates.mjs` | `scripts/gates.mjs` |
| G14 | **Própria.** Todo caminho citado entre crases no `AGENTS.md` existe | `scripts/gates.mjs` | `scripts/gates.mjs` |

### Como as ferramentas enxergam os casos difíceis
- **Imports só de tipo (G6, G8):** o TypeScript apaga `import type` na compilação. Com
  `tsPreCompilationDeps: true`, o dependency-cruiser analisa o código *antes* disso e vê `import type`,
  `export type ... from` e `import('x').T`. Também vê `require`, `import x = require()` e `import()` dinâmico.
- **Tipos do Express:** `@types/express`, `express-serve-static-core` e `@types/multer` contam como
  Express e multer na G6.
- **G5 em todas as formas:** `process.env`, `process['env']`, `const { env } = process`,
  `import { env } from 'node:process'`, `globalThis.process.env`, `import.meta.env`,
  `import.meta['env']` e `const { env } = import.meta`.
- **Supressão não funciona:** os configs do ESLint usam `noInlineConfig: true` (o `eslint-disable`
  é ignorado e acusado), e `@typescript-eslint/ban-ts-comment` barra `@ts-ignore`, `@ts-expect-error`
  e `@ts-nocheck`. Nenhum arquivo de `api/src/` ou `web/src/` fica fora das ferramentas; as únicas
  exceções são as que definem a regra: `src/config/` na G5 e na G12, e `src/repositories/` na G11.
- **Ferramenta quebrada não passa:** se uma ferramenta não produzir saída legível, o gate falha
  com o nome da verificação em vez de passar em silêncio.

## Regras próprias: motivação e exemplo de violação

Os exemplos ficam em `kit-gates/violacoes/G11-*`, `G12-*` e `G13-*`, no formato do kit (arquivos
`.modelo` que nenhuma ferramenta lê). Para aplicar e conferir que os gates falham:

```bash
bash kit-gates/verificar.sh . "./scripts/gates.sh" G11
bash kit-gates/verificar.sh . "./scripts/gates.sh" G12
bash kit-gates/verificar.sh . "./scripts/gates.sh" G13
```

O kit planta o arquivo, roda os gates, confere a linha `G1x <arquivo>` e desfaz tudo (exige `git status` limpo).
Para aplicar na mão: copie o `.modelo` para o caminho indicado dentro de `arquivos/`, sem a extensão
`.modelo`, e rode `./scripts/gates.sh`.

- **G11, Prisma só nos repositórios.** O worker de triagem criava um `PrismaClient` próprio e
  consultava o banco direto, enquanto a API passava pelos repositórios. A G4 só olha `http/` e não
  pegava isso. Com a regra, todo acesso a dados passa por `api/src/repositories/`, e trocar de
  consulta ou de banco mexe num lugar só. Exemplo: `G11-prisma-no-worker` (um job novo com `new PrismaClient()`).
- **G12, sem endereço fixo.** O Balcão "achava que era a única cópia": CORS preso em
  `http://localhost:5173`, front apontando para `http://localhost:4000` em três lugares e anexos em
  `/tmp/balcao/uploads`. Na segunda worktree tudo isso vira conflito. Endereço agora só vem da
  configuração (`api/src/config/env.ts`, `web/src/config/`), que o `up.sh` preenche por cópia.
  Exemplos: `G12-a-endereco-fixo-na-api` e `G12-b-endereco-fixo-no-front`.
- **G13, harness executável.** Um agente commitou `scripts/gates.sh` sem o bit de execução (o disco
  do Windows não guarda esse bit) e o kit recebeu `Permission denied` num clone novo; depois, um
  `git commit -- <caminho>` descartou o modo que estava no índice (`docs/incidentes.md`). A regra confere
  o disco e o índice, e roda no pre-commit, onde o Git expõe o índice que vai de fato para o commit.
  Exemplo: `G13-script-sem-permissao` (no Linux e no macOS, o arquivo plantado sai sem `+x`).

- **G14, o AGENTS.md não cita caminho inexistente.** O `CLAUDE.md` antigo citava pastas e comandos que
  não existiam (`controllers/`, `api/tests/`, `npm run migrate`), e um agente commitou o `AGENTS.md` novo
  citando `docs/incidentes.md` antes de criar o arquivo; o agente que auditou a documentação travou
  nisso. A regra lê cada trecho entre crases do `AGENTS.md` e confere se o caminho existe (ignora o
  que a subida gera: `.balcao/`, `api/.env`, `web/.env.local`). Exemplo versionado:
  `docs/exemplos/G14-caminho-inexistente.txt`, uma linha que cita dois caminhos que não existem:
  ```bash
  cat docs/exemplos/G14-caminho-inexistente.txt >> AGENTS.md && ./scripts/gates.sh; git checkout AGENTS.md
  ```

## Como acrescentar uma regra
1. Escolha a ferramenta (dependência: `.dependency-cruiser.cjs`; sintaxe: `no-restricted-syntax`
   com mensagem começando por `Gnn:`; outra coisa: um `checks.push` em `scripts/gates.mjs`).
2. Use o ID da regra como `name` (cruiser) ou prefixo da mensagem (ESLint): é o que vira a linha final.
3. Crie um exemplo em `kit-gates/violacoes/Gnn-*` e rode o kit para ver a violação `barrada`.
4. Rode o kit inteiro de novo: uma opção errada numa ferramenta pode desligar outra regra em silêncio.
