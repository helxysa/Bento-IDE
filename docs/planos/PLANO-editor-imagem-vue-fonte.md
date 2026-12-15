# Plano: imagem e PDF no editor, .vue/.tsx com cor e Volar, JetBrains Mono (v0.1.8)

## Pedido
1. PDF e imagem (png, jpg, jpeg, gif, webp, svg) abrem numa aba do editor, inclusive pelo `open_file` do MCP; erro claro para arquivo grande ou corrompido.
2. `.vue` e `.tsx` com cor certa; Shift+Alt+F com o Prettier do projeto (ou o embutido); erros e autocomplete de TS no `.vue`.
3. JetBrains Mono embutida como fonte do código (editor e terminais), ligaduras desligadas, sem mexer na fonte salva.

Fora: editar imagem, anotar PDF.

## Decisões
- SVG abre como imagem, com ícone "Ver o código do SVG" (abre no editor, gramática XML).
- `@theia/plugin-ext` + extensões VS Code embutidas, versões fixas do Open VSX (R43, FF-33): Volar 2.2.12, TypeScript 1.95.3, Prettier 12.4.0 e gramáticas TS/JS/HTML/CSS/SCSS/XML.
- Volar 3 (modo híbrido) não funciona no Theia: remenda em memória a extensão de TypeScript e depende da ordem de ativação. Ficou Volar 2.2.12 com `vue.server.hybridMode: false`.
- O Volar procura o TypeScript em `<appRoot>/extensions/node_modules/typescript` (appRoot = pasta do Theia): em dev, link criado pelo `download:plugins` (`scripts/bundled-typescript.mjs`); no AppImage, cópia pelo electron-builder.
- Workspace Trust desligado por padrão (o diálogo travava as extensões em cada aba).
- Prettier é o formatador padrão só nas linguagens que ele formata (sem a pergunta "Format Document With…").
- Shift+Alt+F registrado (no Linux o padrão do Theia é Ctrl+Shift+I, que continua).
- Cores: tema Dracula em escopos TextMate (`syntax/draculaTheme.ts`), registrado como `dark-theia` antes do serviço TextMate ler (`BentoTextmateService`). Monarch só para JSON, Markdown, YAML, shell e Python.

## Validação
- Passada 1 (mecânica): `yarn check:all` (471 unitários, 55 fitness), `yarn build`, `yarn build:ide` verdes; nenhum processo de teste órfão.
- Passada 2 (requisitos), backend do Theia com o Electron como Node + Chromium headless, config zerada: `.vue` (AppShell.vue real) e `.tsx` (AuthContext.tsx do classup) com linguagem `vue`/`typescriptreact` e cores Dracula conferidas token a token (`v-if` rosa, `false` roxo); `Erro.vue` acusa `Type 'string' is not assignable to type 'number'`; Shift+Alt+F formata com o Prettier; JetBrains Mono carregada, `liga`/`calt` 0; PNG, SVG (com ícone de código → `xml`), PNG corrompido (mensagem) e PDF abertos pelo `openFile` do MCP; zoom 150% e 100%.
- Passada 3 (constitution e revisão): R43/R44 novas; FF-03 deixou de varrer `app-browser/plugins` (código de terceiros); FF-17 levou a base comum `files/BentoFileViewerWidget.ts`; SVG em `<img>` (script não roda).

## Sugestões
- O plugin-ext trouxe ícones de Debug e Testes na barra lateral do Theia; dá para esconder numa próxima entrega.
- Cada aba ganha um processo de extensões; o do Vue e o do TypeScript sobem só ao abrir arquivo dessas linguagens.
