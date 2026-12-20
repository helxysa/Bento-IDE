# Plano — tela "Ferramentas" (bento-ide / bento-browser)

Base: `../handoffs/HANDOFF-ferramentas.md`. Fluxo dev-workflow; ela pediu para executar até o fim (sem parar para aprovação).

## Fase 1 — Pedido

Item "Ferramentas" nas Configurações abre um modal que explica os MCPs do Claude do Bento (`bento-ide`, `bento-browser`) e tem dois toggles persistidos em `~/.config/bento/tools-settings.json`: ligar/desligar o `bento-browser` (Chromium headless + MCP + globo) e bloquear navegadores concorrentes no Claude do Bento. O globo ganha bolinha quando o Claude abre/navega página. A orientação `--append-system-prompt` passa a cobrir todas as ferramentas. Vale para o próximo Claude da aba (↺).

Fora do escopo: MCPs de usuário/projeto, Claude fora do Bento, chat do Bento, scripts fish, `~/.claude*`.

## Fase 2 — Pesquisa (fatos)

- Comando do Claude: `ClaudeTerminalLauncher.ts:73-75` (`--mcp-config` + `--append-system-prompt IDE_GUIDANCE`, texto em `:50-57`).
- Decisão de injetar o navegador: `buildClaudeTerminal.ts:185` (`BROWSER_PREVIEW_ENABLED`, `buildBrowserPreview.ts:216`) e `:202-206` (`prepareMcpConfig`).
- `IdeMcpRuntime.writeConfigForTab(tabId, endpoint)` só inclui `bento-browser` com endpoint (`IdeMcpRuntime.ts:157-172`).
- Registro do navegador: `BrowserPreviewRegistry.ts` (`ensure`, `stop`, `handleExit`, `killAllNow`); CDP: `CdpConnection.ts`; eventos `Target.*` já usados em `ScreencastSession.ts:174`.
- Renderer: globo `BrowserButton.tsx`, usado em `ClaudePanelActions.tsx:41` com `BROWSER_PANEL_ENABLED` (`renderer/features/browser-preview/index.ts:2`); painel em `ProjectIdeShellPage.tsx:226`.
- Menu: `SettingsMenuPopover.tsx` (item Agentes `:96-110`), `WindowNavbarControls.tsx`; usado em `ProjectIdeShellPage.tsx:156` e `WorkspacesOverviewPage.tsx:104`. Estado de modal: `useShellOverlays.ts` (`agentsOpen`).
- Padrão de repositório JSON lido a cada uso + escrita atômica 0600: `JsonFileClaudeAccountRepository.ts:216-253`.
- Padrão feature main+IPC: `main/features/agents/` + `bootstrap/buildAgents.ts` + `shared/contracts/agents-ipc.ts` + `preload/index.ts:543`.
- Doc oficial (code.claude.com/docs/en/permissions e cli-reference, conferido em 2026-12-09): `mcp__<server>` e `mcp__<server>__*` casam todas as tools do servidor; `--disallowedTools` recebe regras separadas por espaço; `--no-chrome` "Disable Chrome browser integration for this session". CLI instalado 2.1.341 lista `--disallowedTools <tools...>` e `--no-chrome`.

## Fase 3 — Causa

Feature nova. Motivo do bloqueio: numa sessão real o Claude escolheu o Claude in Chrome em vez do `bento-browser` (nada no comando impedia). n/a para bug.

## Fase 4 — Regras

- C1 complexidade ≤ 10 por função (`eslint.config.mjs`).
- C2 ≤ 250 linhas úteis por arquivo (`eslint.config.mjs`).
- C3 features só se importam pelo `index.ts` (FF-02, `tests/fitness/feature-boundaries.fitness.spec.ts`).
- C4 `.tsx` não chama `window.bentoApi` (FF-01, `architecture-layers.fitness.spec.ts`).
- C5 core-domain sem fs/path/electron/react (FF-01 + `no-restricted-imports`).
- C6 sem `any`; `exactOptionalPropertyTypes`.
- C7 IPC com zod + `IpcResponse`.
- C8 visual do app (`#181a1f`/`#1b1d23`, `white/[0.08]`, `rounded-md`, `text-[11px]`, lucide), sem chips/badges.

## Fase 5 — Estratégia

A) Config lida no `prepare` do launcher (escolhida): launcher recebe `getToolsSettings`, monta flags e orientação; `prepareMcpConfig(tabId, { browser })`. Uma fonte de verdade, vale por aba no próximo Claude, testável com fake.
B) Config lida só no bootstrap (constante dinâmica): exige reiniciar o app — contra a decisão "vale no ↺".
C) Gravar `permissions.deny` num settings.json do Claude: mexe em `~/.claude*` / pasta da conta — proibido.

Reversão: apagar `tools-settings.json` volta aos padrões (navegador ligado, bloqueio ligado); remover a feature = reverter os arquivos listados abaixo.

## Fase 6 — Tarefas

- T1 core-domain `features/tools-settings`: `ToolsSettingsDto`, `DEFAULT_TOOLS_SETTINGS`, `competingBrowserDenyRules`, `buildIdeGuidance`; `pageActivityUrl` em `BrowserPreview.ts`; specs.
- T2 main `features/tools-settings`: `JsonFileToolsSettingsRepository` (+spec) e `ToolsSettingsIpcController` (GET/SET, zod); contrato `shared/contracts/tools-settings-ipc.ts`; preload; `BentoApi.toolsSettings`.
- T3 launcher: `getToolsSettings`, flags `--disallowedTools … --no-chrome`, `buildIdeGuidance`; `prepareMcpConfig(tabId, options)`; specs novos.
- T4 bootstrap: `buildToolsSettings`, `buildClaudeTerminal` lê a config (navegador desligado = para o Chromium da aba e não injeta MCP); remover `BROWSER_PREVIEW_ENABLED`; desligar no modal para os navegadores abertos.
- T5 atividade do navegador: `BrowserActivityObserver` (CDP, sem screencast), registry emite `ACTIVITY_EVENT`; bridge `onActivity`; teste de integração headless.
- T6 renderer: feature `tools-settings` (store + hook `useToolsSettings`, `ToolsSettingsModal`), item "Ferramentas" no menu, estado em `useShellOverlays`/Overview, globo some com navegador desligado, bolinha (`useBrowserActivity`) no `BrowserButton`; remover `BROWSER_PANEL_ENABLED`.
- T7 docs: `docs/navegador-integrado.md`, `docs/claude-terminal-mcp.md`.

Rastreio: item+modal → T6; toggle navegador → T2,T3,T4,T6; bloqueio → T1,T3,T6; bolinha → T1,T5,T6; orientação → T1,T3; persistência → T2; aviso ↺ → T6; doc oficial → Fase 2.

## Fase 7 — Execução

Feito em cima da mudança da outra sessão (navegador virou aba do Theia, painel React removido), sem desfazer nada dela. Ajustes ao plano por causa disso:
- Bolinha vai para a janela principal por um contrato próprio (`browser-activity-ipc.ts`), porque `browser-preview-ipc.ts` só pode ser importado pelo preload da view do Theia; o main usa `LruWebContentsViewPool.sendToHost` (novo).
- Trava no `BrowserPreviewRegistry.ensure` (`isEnabled`): com o navegador desligado, nem o ▶ da aba Navegador restaurada pelo Theia sobe Chromium.
- `BROWSER_PREVIEW_ENABLED` e `BROWSER_PANEL_ENABLED` removidos (substituídos pela config).
- Além do `--disallowedTools`, `--no-chrome` (flag oficial) desliga o Claude in Chrome na sessão.

## Fase 8 — Validação

- Passada 1 (mecânica): `yarn check:all` verde (154 testes + 1 skipped, 10 fitness); `yarn build` ok. `build:ide` não precisou (Theia não foi tocado).
- Passada 2 (requisitos): CLI real 2.1.341 com `-p`, lendo só o `init`: sem flags 223 ferramentas (25 `mcp__playwright`), com flags 198 (0 `mcp__playwright`), demais servidores iguais. Bolinha e trava testadas com Chromium headless real (`BrowserActivity.integration.spec.ts`). Repositório, launcher e domínio com unitários. UI não vista na janela (regra: sem janela sem o ok dela).
- Passada 3 (revisão): C1–C8 ok via lint/fitness; nenhum segredo no diff; nenhum Chromium órfão ao final.
- Teste "responsivo" da outra sessão falhava por Chromium órfão na porta fixa 39300+1940 (deixado por execução concorrente/falha anterior); limpo, passa 3/3. Não é bug de código.
