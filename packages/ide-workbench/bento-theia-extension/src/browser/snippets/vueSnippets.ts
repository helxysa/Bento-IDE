/** Snippet do editor: `prefix` é o que se digita; `body` usa a sintaxe de snippet do Monaco ($1, ${1:nome}, $0). */
export interface EditorSnippet {
  readonly prefix: string;
  readonly description: string;
  readonly body: ReadonlyArray<string>;
}

/**
 * Snippets de `.vue` no estilo dos projetos dela: Vue 3, `<script setup lang="ts">`, `<template>`
 * primeiro e sem ponto e vírgula.
 */
export const VUE_SNIPPETS: ReadonlyArray<EditorSnippet> = [
  {
    prefix: 'vbase',
    description: 'Componente Vue 3 (template, script setup com TS e style scoped)',
    body: ['<template>', '  <div>', '    $0', '  </div>', '</template>', '', '<script setup lang="ts">', '$1', '</script>', '', '<style scoped>', '</style>', '']
  },
  {
    prefix: 'vbase-props',
    description: 'Componente Vue 3 com props e emits tipados',
    body: [
      '<template>',
      '  <div>',
      '    $0',
      '  </div>',
      '</template>',
      '',
      '<script setup lang="ts">',
      'interface Props {',
      '  ${1:modelValue}: ${2:string}',
      '}',
      '',
      'const props = defineProps<Props>()',
      'const emit = defineEmits<{',
      "  '${3:update:modelValue}': [value: ${2:string}]",
      '}>()',
      '</script>',
      ''
    ]
  },
  { prefix: 'vtemplate', description: 'Bloco <template>', body: ['<template>', '  $0', '</template>'] },
  { prefix: 'vscript', description: 'Bloco <script setup lang="ts">', body: ['<script setup lang="ts">', '$0', '</script>'] },
  { prefix: 'vstyle', description: 'Bloco <style scoped>', body: ['<style scoped>', '$0', '</style>'] },
  {
    prefix: 'vprops',
    description: 'defineProps tipado',
    body: ['interface Props {', '  ${1:name}: ${2:string}', '}', '', 'const props = defineProps<Props>()$0']
  },
  {
    prefix: 'vprops-defaults',
    description: 'defineProps com withDefaults',
    body: [
      'interface Props {',
      '  ${1:name}?: ${2:string}',
      '}',
      '',
      'const props = withDefaults(defineProps<Props>(), {',
      "  ${1:name}: ${3:''}",
      '})$0'
    ]
  },
  {
    prefix: 'vemits',
    description: 'defineEmits tipado',
    body: ['const emit = defineEmits<{', '  ${1:change}: [${2:value}: ${3:string}]', '}>()$0']
  },
  { prefix: 'vref', description: 'ref tipado', body: ['const ${1:name} = ref<${2:string}>(${3})$0'] },
  { prefix: 'vcomputed', description: 'computed', body: ['const ${1:name} = computed(() => ${2})$0'] },
  {
    prefix: 'vwatch',
    description: 'watch de uma fonte',
    body: ['watch(${1:source}, (${2:value}) => {', '  $0', '})']
  },
  { prefix: 'vonmounted', description: 'onMounted', body: ['onMounted(${1:async }() => {', '  $0', '})'] },
  { prefix: 'vonunmounted', description: 'onUnmounted', body: ['onUnmounted(() => {', '  $0', '})'] },
  { prefix: 'vroute', description: 'useRoute', body: ['const route = useRoute()$0'] },
  { prefix: 'vrouter', description: 'useRouter', body: ['const router = useRouter()$0'] },
  {
    prefix: 'vstore',
    description: 'Store Pinia (setup store)',
    body: [
      "export const use${1:Name}Store = defineStore('${2:name}', () => {",
      '  const ${3:items} = ref<${4:string}[]>([])',
      '',
      '  $0',
      '',
      '  return { ${3:items} }',
      '})'
    ]
  },
  { prefix: 'vexpose', description: 'defineExpose', body: ['defineExpose({ ${1} })$0'] },
  {
    prefix: 'vfor',
    description: 'v-for com :key',
    body: ['<${1:div} v-for="${2:item} in ${3:items}" :key="${2:item}.${4:id}">', '  $0', '</${1:div}>']
  },
  { prefix: 'vif', description: 'v-if', body: ['<${1:div} v-if="${2:condition}">', '  $0', '</${1:div}>'] },
  { prefix: 'velse', description: 'v-else', body: ['<${1:div} v-else>', '  $0', '</${1:div}>'] },
  { prefix: 'vmodel', description: 'v-model', body: ['v-model="${1:value}"$0'] },
  { prefix: 'von', description: 'Evento @', body: ['@${1:click}="${2:handler}"$0'] },
  { prefix: 'vslot', description: 'Slot nomeado', body: ['<template #${1:default}="{ ${2:item} }">', '  $0', '</template>'] }
];
