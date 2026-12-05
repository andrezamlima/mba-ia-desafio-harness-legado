#!/usr/bin/env node
// Gates do Balcão: roda todas as verificações (sem parar na primeira falha) e termina
// com uma linha por violação: "<ID> <arquivo> [detalhe]". Sai com 1 se houver violação.
//
//   node scripts/gates.mjs            todas as regras
//   node scripts/gates.mjs --rapido   tipo (G1), lint (G2, G5, G12), G13 e G14: usado no pre-commit
//
// Regras e ferramentas: docs/gates.md
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RAPIDO = process.argv.includes('--rapido')
const TMP = mkdtempSync(path.join(tmpdir(), 'balcao-gates-'))

function run(pkg, bin, args) {
  const cwd = path.join(ROOT, pkg)
  const exe = path.join(cwd, 'node_modules', '.bin', bin)
  return new Promise((resolve) => {
    if (!existsSync(exe)) {
      resolve({ code: 127, stdout: '', stderr: `${pkg}/node_modules/.bin/${bin} não existe: rode ./scripts/up.sh (ou npm ci em ${pkg}/)` })
      return
    }
    const child = spawn(exe, args, { cwd, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('error', (err) => resolve({ code: 127, stdout, stderr: String(err) }))
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }))
  })
}

// Caminho relativo à raiz do repositório, com "/" (ex.: api/src/http/app.ts).
function rel(pkg, file) {
  const abs = path.isAbsolute(file) ? file : path.join(ROOT, pkg, file)
  return path.relative(ROOT, abs).split(path.sep).join('/')
}

function parseJson(text) {
  const start = text.indexOf('{')
  const startArr = text.indexOf('[')
  const i = startArr !== -1 && (start === -1 || startArr < start) ? startArr : start
  if (i === -1) return null
  try {
    return JSON.parse(text.slice(i))
  } catch {
    return null
  }
}

const checks = []

// G13 (regra própria): scripts do harness e hooks precisam ser executáveis, no disco
// e no índice do Git. Sem isso o clone novo recebe "Permission denied" (docs/incidentes.md).
function gitIndexModes() {
  return new Promise((resolve) => {
    const child = spawn('git', ['ls-files', '-s', '--', 'scripts', '.githooks'], { cwd: ROOT })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.on('error', () => resolve(new Map()))
    child.on('close', () => {
      const modes = new Map()
      for (const line of out.split('\n')) {
        const m = line.match(/^(\d+) \S+ \d+\t(.+)$/)
        if (m) modes.set(m[2], m[1])
      }
      resolve(modes)
    })
  })
}

checks.push({
  name: 'harness executável (git + disco)',
  ids: ['G13'],
  exec: async () => ({ code: 0, stdout: '', stderr: '', modes: await gitIndexModes() }),
  parse: ({ modes }) => {
    const out = []
    const files = []
    for (const dir of ['scripts', '.githooks']) {
      const abs = path.join(ROOT, dir)
      if (!existsSync(abs)) continue
      for (const name of readdirSync(abs)) {
        const file = `${dir}/${name}`
        if (!statSync(path.join(ROOT, file)).isFile()) continue
        if (dir === 'scripts' && !name.endsWith('.sh')) continue
        files.push(file)
      }
    }
    for (const file of files) {
      const onDisk = (statSync(path.join(ROOT, file)).mode & 0o111) !== 0
      const inIndex = modes.get(file)
      if (!onDisk) out.push({ id: 'G13', file, detail: 'sem permissão de execução no disco (chmod +x)' })
      else if (inIndex && inIndex !== '100755')
        out.push({ id: 'G13', file, detail: 'sem permissão de execução no Git (git update-index --chmod=+x)' })
    }
    return out
  },
})

// G14 (regra própria): todo caminho citado entre crases no AGENTS.md existe. Ficam de fora
// os gerados pela subida (.balcao/, api/.env, web/.env.local), globs e placeholders.
checks.push({
  name: 'AGENTS.md sem caminho inexistente',
  ids: ['G14'],
  exec: async () => ({ code: 0, stdout: '', stderr: '' }),
  parse: () => {
    const file = path.join(ROOT, 'AGENTS.md')
    if (!existsSync(file)) return [{ id: 'G14', file: 'AGENTS.md', detail: 'AGENTS.md não existe' }]
    const generated = /^(\.balcao(\/|$)|api\/\.env$|web\/\.env\.local$)/
    const out = []
    for (const [, span] of readFileSync(file, 'utf8').matchAll(/`([^`]+)`/g)) {
      for (const raw of span.split(/\s+/)) {
        const token = raw.replace(/^\.\//, '').replace(/[",;)]+$/, '')
        if (!/^[\w.-]+(\/[\w.-]*)+$|^[\w-]+\.(md|ts|tsx|sh|mjs|json|ya?ml)$/.test(token)) continue
        if (token.includes('...') || generated.test(token)) continue
        if (!existsSync(path.join(ROOT, token))) out.push({ id: 'G14', file: 'AGENTS.md', name: token, detail: `cita ${token}, que não existe` })
      }
    }
    return out
  },
})

// G1: tipos
for (const pkg of ['api', 'web']) {
  checks.push({
    name: `tipos ${pkg} (tsc)`,
    ids: ['G1'],
    exec: () => run(pkg, 'tsc', ['--noEmit', '--pretty', 'false', '-p', 'tsconfig.json']),
    parse: ({ stdout, stderr }) => {
      const out = []
      for (const line of (stdout + stderr).split('\n')) {
        const m = line.match(/^(.+?)\(\d+,\d+\): error (TS\d+)/)
        if (m) out.push({ id: 'G1', file: rel(pkg, m[1]), detail: m[2] })
        else if (/^error TS\d+/.test(line)) out.push({ id: 'G1', file: `${pkg}/tsconfig.json`, detail: line.trim() })
      }
      return out
    },
  })
}

// G2, G5, G12: lint
for (const pkg of ['api', 'web']) {
  checks.push({
    name: `lint ${pkg} (eslint)`,
    ids: ['G2', 'G5', 'G12'],
    exec: () => run(pkg, 'eslint', ['.', '--format', 'json', '--max-warnings', '0']),
    parse: ({ stdout }) => {
      const data = parseJson(stdout)
      if (!Array.isArray(data)) return null
      const out = []
      for (const result of data) {
        for (const msg of result.messages) {
          const own = msg.ruleId === 'no-restricted-syntax' && msg.message.match(/^(G\d+):/)
          out.push({ id: own ? own[1] : 'G2', file: rel(pkg, result.filePath), detail: msg.ruleId || 'parse' })
        }
      }
      return out
    },
  })
}

if (!RAPIDO) {
  // G3: testes unitários da API
  checks.push({
    name: 'testes unitários api (vitest)',
    ids: ['G3'],
    exec: () => run('api', 'vitest', ['run', '--reporter=json', `--outputFile=${path.join(TMP, 'vitest.json')}`]),
    parse: ({ code }) => {
      const file = path.join(TMP, 'vitest.json')
      if (!existsSync(file)) return null
      const data = JSON.parse(readFileSync(file, 'utf8'))
      const out = []
      for (const t of data.testResults || []) {
        if (t.status !== 'passed') out.push({ id: 'G3', file: rel('api', t.name), detail: 'teste falhou' })
      }
      if (code !== 0 && out.length === 0) out.push({ id: 'G3', file: 'api/vitest.config.mts', detail: 'vitest falhou' })
      return out
    },
  })

  // G4, G6, G7, G8, G9, G11: dependências
  const cruise = { api: ['src', 'prisma', 'test'], web: ['src', 'vite.config.ts'] }
  for (const pkg of ['api', 'web']) {
    checks.push({
      name: `dependências ${pkg} (dependency-cruiser)`,
      ids: pkg === 'api' ? ['G4', 'G6', 'G7', 'G9', 'G11'] : ['G8', 'G9'],
      exec: () => run(pkg, 'depcruise', [...cruise[pkg], '--output-type', 'json']),
      parse: ({ stdout }) => {
        const data = parseJson(stdout)
        if (!data || !data.summary) return null
        return data.summary.violations.map((v) => ({
          id: v.rule.name,
          file: rel(pkg, v.from),
          detail: `importa ${v.to}`,
        }))
      },
    })
  }

  // G10: código morto (arquivo, export e dependência sem uso)
  for (const pkg of ['api', 'web']) {
    checks.push({
      name: `código morto ${pkg} (knip)`,
      ids: ['G10'],
      exec: () => run(pkg, 'knip', ['--reporter', 'json', '--no-progress', '--no-exit-code']),
      parse: ({ stdout }) => {
        const data = parseJson(stdout)
        if (!data || !Array.isArray(data.issues)) return null
        const out = []
        const kinds = {
          files: 'arquivo sem uso',
          dependencies: 'dependência sem uso',
          devDependencies: 'dependência de dev sem uso',
          optionalPeerDependencies: 'dependência sem uso',
          unlisted: 'dependência não declarada',
          binaries: 'binário não declarado',
          unresolved: 'import não resolvido',
          exports: 'export sem uso',
          types: 'tipo exportado sem uso',
          nsExports: 'export sem uso',
          nsTypes: 'tipo exportado sem uso',
          duplicates: 'export duplicado',
          enumMembers: 'membro de enum sem uso',
          namespaceMembers: 'membro de namespace sem uso',
        }
        for (const issue of data.issues) {
          for (const [kind, label] of Object.entries(kinds)) {
            const list = Array.isArray(issue[kind]) ? issue[kind].flat() : []
            for (const item of list) {
              const name = kind === 'files' ? '' : ` ${item.name ?? ''}`
              out.push({ id: 'G10', file: rel(pkg, issue.file), detail: `${label}${name}`.trim(), name: name.trim() })
            }
          }
        }
        return out
      },
    })
  }
}

const started = Date.now()
const results = await Promise.all(
  checks.map(async (check) => {
    const t0 = performance.now()
    const res = await check.exec()
    let violations = null
    try {
      violations = check.parse(res)
    } catch {
      violations = null
    }
    if (violations === null) {
      // A ferramenta não produziu saída legível: falha, nunca passa em silêncio.
      const msg = (res.stderr || res.stdout).trim().split('\n').slice(-3).join(' | ')
      violations = [{ id: check.ids[0], file: check.name, detail: `a ferramenta falhou (código ${res.code}): ${msg}` }]
    } else if (res.code !== 0 && violations.length === 0 && !check.name.startsWith('código morto')) {
      const msg = (res.stderr || res.stdout).trim().split('\n').slice(-3).join(' | ')
      violations = [{ id: check.ids[0], file: check.name, detail: `saiu com código ${res.code}: ${msg}` }]
    }
    return { check, violations, ms: performance.now() - t0 }
  }),
)
rmSync(TMP, { recursive: true, force: true })

console.log(`Gates do Balcão${RAPIDO ? ' (modo rápido: tipo, lint, G13 e G14)' : ''}\n`)
for (const { check, violations, ms } of results) {
  const status = violations.length === 0 ? 'ok   ' : 'FALHA'
  console.log(`  ${status} ${check.name} [${check.ids.join(', ')}] ${(ms / 1000).toFixed(1)}s`)
}

const lines = new Map()
for (const { violations } of results) {
  for (const v of violations) {
    const key = `${v.id} ${v.file}${v.name ? ` ${v.name}` : ''}`
    if (!lines.has(key)) lines.set(key, v.detail)
  }
}
const order = (k) => Number(k.match(/^G(\d+)/)?.[1] ?? 99)
const sorted = [...lines.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b))

console.log(`\nTempo total: ${((Date.now() - started) / 1000).toFixed(1)}s`)
if (sorted.length === 0) {
  console.log('\nNenhuma violação. Gates passaram.')
  process.exit(0)
}
console.log(`\nViolações (${sorted.length}):`)
for (const key of sorted) console.log(`${key}  # ${lines.get(key)}`)
process.exit(1)
