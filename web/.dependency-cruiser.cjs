// Regras de dependência do front. Faz parte dos gates (scripts/gates.mjs).
// O nome de cada regra é o ID que aparece na lista final dos gates.
// tsPreCompilationDeps: true faz o cruiser enxergar também os imports só de tipo.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'G8',
      comment: 'Nada em web/ importa arquivos de api/ (inclusive imports só de tipo). O front define os próprios tipos.',
      severity: 'error',
      from: {},
      to: { path: '^\\.\\./api/' },
    },
    {
      name: 'G9',
      comment: 'Nenhum import circular em src/.',
      severity: 'error',
      from: { path: '^src/' },
      to: { circular: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: ['node_modules', '^\\.\\./'] },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'require', 'node', 'default'],
      mainFields: ['types', 'typings', 'module', 'main'],
      extensions: ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.json'],
    },
  },
}
