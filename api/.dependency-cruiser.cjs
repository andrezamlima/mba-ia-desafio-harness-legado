// Regras de dependência da API. Faz parte dos gates (scripts/gates.mjs).
// O nome de cada regra é o ID que aparece na lista final dos gates.
// tsPreCompilationDeps: true faz o cruiser enxergar também os imports só de tipo
// (import type, import('x').T), que o TypeScript apaga na compilação.
const PRISMA = '(^|/)node_modules/(@prisma/client|\\.prisma)(/|$)'
const EXPRESS_OR_MULTER =
  '(^|/)node_modules/(express|multer|express-serve-static-core|@types/(express|multer|express-serve-static-core))(/|$)'

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'Nada em src/http/ importa @prisma/client nem módulos de src/repositories/. Rotas falam com serviços.',
      severity: 'error',
      from: { path: '^src/http/' },
      to: { path: [PRISMA, '^src/repositories/'] },
    },
    {
      name: 'G6',
      comment: 'Nada em src/services/ importa express, multer ou src/http/ (inclusive imports só de tipo).',
      severity: 'error',
      from: { path: '^src/services/' },
      to: { path: [EXPRESS_OR_MULTER, '^src/http/'] },
    },
    {
      name: 'G7',
      comment: 'O pacote openai só é importado em src/integrations/.',
      severity: 'error',
      from: { pathNot: '^src/integrations/' },
      to: { path: '(^|/)node_modules/openai(/|$)' },
    },
    {
      name: 'G9',
      comment: 'Nenhum import circular em src/.',
      severity: 'error',
      from: { path: '^src/' },
      to: { circular: true },
    },
    {
      name: 'G11',
      comment:
        'Regra própria: @prisma/client só é importado em src/repositories/. Worker, serviços e jobs usam repositórios.',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/repositories/' },
      to: { path: PRISMA },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
    detectProcessBuiltinModuleCalls: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'require', 'node', 'default'],
      mainFields: ['types', 'typings', 'module', 'main'],
      extensions: ['.ts', '.d.ts', '.js', '.mjs', '.cjs', '.json'],
    },
  },
}
