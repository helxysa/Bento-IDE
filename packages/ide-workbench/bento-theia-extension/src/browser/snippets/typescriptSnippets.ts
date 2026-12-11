import { type EditorSnippet } from './vueSnippets.js';

/** Front dos projetos dela (Vue 3 + TS, axios via `@/lib/api`, Vitest, Zod, Playwright): aspas simples, sem ponto e vírgula. */
export const TYPESCRIPT_SNIPPETS: ReadonlyArray<EditorSnippet> = [
  {
    prefix: 'composable',
    description: 'Composable use… com estado e retorno',
    body: [
      "import { ref } from 'vue'",
      '',
      'export function use${1:Name}() {',
      '  const ${2:loading} = ref(false)',
      '',
      '  $0',
      '',
      '  return { ${2:loading} }',
      '}'
    ]
  },
  {
    prefix: 'service',
    description: 'Serviço com axios (api de @/lib/api)',
    body: [
      "import { api } from '@/lib/api'",
      '',
      'export interface ${1:Item} {',
      '  id: number',
      '  $2',
      '}',
      '',
      "const BASE = '/${3:items}/'",
      '',
      'export const ${4:item}Service = {',
      '  list: () => api.get<${1:Item}[]>(BASE).then((r) => r.data),',
      '  get: (id: number) => api.get<${1:Item}>(`\\${BASE}\\${id}/`).then((r) => r.data),',
      '  create: (data: Partial<${1:Item}>) => api.post<${1:Item}>(BASE, data).then((r) => r.data),',
      '  update: (id: number, data: Partial<${1:Item}>) => api.put<${1:Item}>(`\\${BASE}\\${id}/`, data).then((r) => r.data),',
      '  remove: (id: number) => api.delete(`\\${BASE}\\${id}/`)',
      '}$0'
    ]
  },
  {
    prefix: 'describe',
    description: 'Bloco describe do Vitest',
    body: ["import { describe, expect, it } from 'vitest'", '', "describe('${1:assunto}', () => {", "  it('${2:faz algo}', () => {", '    $0', '  })', '})']
  },
  { prefix: 'it', description: 'Caso de teste do Vitest', body: ["it('${1:faz algo}', ${2:async }() => {", '  $0', '})'] },
  {
    prefix: 'vimock',
    description: 'vi.mock de um módulo',
    body: ["vi.mock('${1:@/lib/api}', () => ({", '  ${2:api}: { ${3:get}: vi.fn() }', '}))$0']
  },
  {
    prefix: 'zod',
    description: 'Schema Zod com o tipo inferido',
    body: [
      "import { z } from 'zod'",
      '',
      'export const ${1:item}Schema = z.object({',
      '  ${2:name}: z.${3:string}(),$0',
      '})',
      '',
      'export type ${4:Item} = z.infer<typeof ${1:item}Schema>'
    ]
  },
  {
    prefix: 'pwtest',
    description: 'Teste Playwright (page + expect)',
    body: [
      "import { expect, test } from '@playwright/test'",
      '',
      "test('${1:faz algo}', async ({ page }) => {",
      "  await page.goto('${2:/}')",
      '  $0',
      '})'
    ]
  }
];
