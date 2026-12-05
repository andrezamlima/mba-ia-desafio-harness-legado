# Arquitetura da API e do front

## Camadas da API (`api/src/`)

```
main.ts ──> container.ts ──> services/ ──> repositories/ ──> @prisma/client
   │              │              │
   └──> http/ ────┘ (só tipos)   └──> domain/, integrations/ (openai), config/
jobs/triage-worker.ts ──> repositories/, integrations/
```

| Pasta | Papel | Pode importar | Não pode importar |
|---|---|---|---|
| `config/` | Lê o ambiente (`process.env`) e exporta `env`, `apiUrl`, `corsOrigin` | `zod` | - |
| `domain/` | Tipos (`Ticket`, `User`, `Reply`, `Attachment`), `AppError`, funções puras | - | `http/`, `repositories/`, pacotes de infraestrutura |
| `repositories/` | Acesso a dados com Prisma (único lugar com `@prisma/client`, G11) | `domain/`, `config/` | `http/`, `services/` |
| `integrations/` | Cliente de IA, real (`openai`, G7) e fake | `domain/`, `config/` | `http/` |
| `services/` | Regras de negócio; lançam `AppError(status, code, message)` | `domain/`, `repositories/` (interfaces), `integrations/` | `express`, `multer`, `http/` (G6) |
| `http/` | App Express, rotas, middlewares, tradução de `AppError` para `{"error","message"}` | `services/`, `domain/`, `config/`, tipo `Services` de `container.ts` | `@prisma/client`, `repositories/` (G4) |
| `container.ts` | Composição: cria repositórios e serviços | tudo | - |
| `jobs/triage-worker.ts` | Worker de triagem, processo separado da API | `repositories/`, `integrations/`, `config/` | `@prisma/client` direto (G11) |

### Receitas
- **Rota nova:** crie ou edite a função em `api/src/http/routes/<recurso>.ts` (recebe `services`),
  registre em `api/src/http/app.ts`. A regra de negócio vai num serviço; o usuário autenticado vem
  de `currentUser(res)` (`api/src/http/middlewares/auth.ts`).
- **Erro de negócio:** `throw new AppError(404, 'not_found', 'Chamado não encontrado')` no serviço.
  O `errorHandler` responde `{"error": "not_found", "message": "..."}` com o status.
- **Consulta nova:** método no repositório (`api/src/repositories/`), exposto por uma interface que
  o serviço recebe no construtor (assim o teste unitário usa um fake, sem banco).
- **Variável de ambiente nova:** acrescente ao schema de `api/src/config/env.ts` (com padrão) e ao
  `api/.env.example`.

## Front (`web/src/`)
- `config/index.ts`: único lugar com `import.meta.env` (G5); `API_URL` vem de `VITE_API_URL`.
- `api/`: chamadas HTTP com `fetch` (`api/client.ts`) e os tipos que o front usa. O front **não**
  importa tipos de `api/` (G8): se a API mudar um tipo, atualize `web/src/api/tickets.ts`.
- `pages/`, `components/`, `utils/`: telas e formatação. O CSS fica em `web/src/styles.css`.
