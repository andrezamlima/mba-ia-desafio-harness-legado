import { z } from 'zod'

// Único lugar da API que lê process.env (G5). Variável vazia vale como ausente,
// do mesmo jeito que o código antigo fazia com `process.env.X || padrão`.
const schema = z.object({
  DATABASE_URL: z.string().default(''),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  JWT_SECRET: z.string().default('dev-secret'),
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z.string().default('/tmp/balcao/uploads'),
  TRIAGE_INTERVAL_MS: z.coerce.number().default(2000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
})

const raw = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ''))

export const env = schema.parse(raw)

export const apiUrl = `http://localhost:${env.PORT}`

// CORS_ORIGIN aceita uma lista separada por vírgula (ex.: o front em localhost e em 127.0.0.1).
const origins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
export const corsOrigin: string | string[] = origins.length === 1 ? origins[0] : origins
