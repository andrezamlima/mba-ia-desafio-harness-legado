// Lint da API. Faz parte dos gates (scripts/gates.mjs):
//   G2  - lint sem erro e sem warning (variável/import sem uso, any explícito, comentário de supressão)
//   G5  - process.env só em src/config/
//   G12 - nenhum endereço fixo (localhost, 127.0.0.1, /tmp/) fora de src/config/
// As mensagens das regras restritas começam com o ID, que o gates usa para classificar a violação.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

const G5 = 'G5: process.env só pode ser lido em api/src/config/. Importe a configuração de lá.'
const G12 = 'G12: endereço fixo (localhost, 127.0.0.1, /tmp/) só em api/src/config/. Leia da configuração.'
const ADDRESS = '/localhost|127\\.0\\.0\\.1|\\/tmp\\//'

const envRules = [
  { selector: "MemberExpression[object.name='process'][property.name='env']", message: G5 },
  { selector: "MemberExpression[object.name='process'][computed=true]", message: G5 },
  { selector: "MemberExpression[property.name='process'][object.name=/^(globalThis|global)$/]", message: G5 },
  { selector: "VariableDeclarator[init.name='process']", message: G5 },
  { selector: "AssignmentExpression[right.name='process']", message: G5 },
  { selector: "ImportDeclaration[source.value=/^(node:)?process$/]", message: G5 },
  { selector: "CallExpression[callee.name='require'][arguments.0.value=/^(node:)?process$/]", message: G5 },
]

const addressRules = [
  { selector: `Literal[value=${ADDRESS}]`, message: G12 },
  { selector: `TemplateElement[value.raw=${ADDRESS}]`, message: G12 },
]

export default tseslint.config(
  { ignores: ['node_modules/**', 'dist/**'] },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { module: 'writable', require: 'readonly' } },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-expect-error': true, 'ts-check': false },
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/config/**'],
    rules: { 'no-restricted-syntax': ['error', ...envRules, ...addressRules] },
  },
)
