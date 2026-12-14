# Handoff — Bento IDE: tela "Ferramentas" nas Configurações (toggles do bento-browser e bloqueio de navegadores concorrentes)

O Bento IDE é um app Electron (yarn workspace em `/home/heloysa/Documentos/projetos/copacabana`, não é repositório git) com `packages/core-domain` (regras puras), `packages/desktop-shell` (main, preload, renderer React) e `packages/ide-workbench` (Theia 1.77.1, uma `WebContentsView` por aba). Cada aba pode abrir o **Claude CLI** numa sessão tmux `<aba>_claude`, mostrada no terminal do Theia. Esse Claude recebe, via `--mcp-config`, dois servidores MCP do Bento: `bento-ide` (editor) e `bento-browser` (Playwright ligado a um Chromium headless da aba, mostrado ao vivo no painel "Navegador", o globo da barra). Esta tarefa cria uma tela para a usuária (Heloysa) ligar/desligar esses recursos e entender o que cada um faz.

Existe também um `HANDOFF.md` na raiz sobre outra feature (contas por Workspace). Não é este trabalho; não apague.

## Seu papel (não mude isso sozinho)

- Respostas em português, sem tabelas, passos curtos, perguntas só com título + pergunta.
- Use o fluxo `/dev-workflow` (skill) para planejar e executar quando ela pedir; para esta tarefa ela já descreveu o que quer (abaixo) e espera implementação até o fim.
- **Nunca abrir janela** (Electron/e2e/Playwright com tela) sem o ok dela. Testes reais sem janela (Chromium `--headless=new`, tmux em socket temporário) são permitidos e preferidos.
- Não commitar. Não mexer nos scripts dela (`~/.config/fish/functions/claude-*.fish`) nem em `~/.claude*`.
- Antes de dizer pronto: `yarn check:all` verde, `yarn build` (e `yarn build:ide` se tocar no Theia), e checar que nenhum Chromium de teste ficou órfão.
- Nunca coloque `Co-Authored-By`/atribuição ao Claude em commit/MR.

## Arquivos e comandos relevantes

- Regras do repo: complexidade ≤ 10 por função, ≤ 250 linhas úteis por arquivo (ESLint), features só se importam pelo `index.ts` (fitness FF-02), componentes `.tsx` não chamam `window.bentoApi` (só hooks), core-domain sem fs/electron/react, sem `any`, `exactOptionalPropertyTypes`, IPC com zod + `IpcResponse`.
- Comandos (da raiz): `yarn check:all` (typecheck+lint+unit+fitness), `yarn build` (core-domain + desktop-shell; core-domain precisa ser buildado para o desktop-shell ver mudanças), `yarn build:ide`.
- `packages/desktop-shell/src/main/features/task-tabs/infrastructure/ClaudeTerminalLauncher.ts`: monta o comando do Claude (`--mcp-config`, `--append-system-prompt IDE_GUIDANCE`), relança se o Claude saiu (`isClaudeRunning`), reinício a pedido (`prepare(tab, true)`). Aqui entram `--disallowedTools` e a nova orientação.
- `packages/desktop-shell/src/main/bootstrap/buildClaudeTerminal.ts`: liga launcher + `IdeMcpRuntime` + `buildBrowserPreview`; hoje usa a constante `BROWSER_PREVIEW_ENABLED` (em `buildBrowserPreview.ts`) para decidir se injeta o `bento-browser`. Trocar por leitura da config persistida.
- `packages/desktop-shell/src/main/features/ide-mcp/infrastructure/IdeMcpRuntime.ts`: `writeConfigForTab(tabId, cdpEndpoint)` inclui `bento-browser` só com endpoint.
- `packages/desktop-shell/src/main/features/browser-preview/` (registro por aba, CDP, screencast, IPC) e `renderer/features/browser-preview/` (painel, `BrowserButton`, flag `BROWSER_PANEL_ENABLED`). Para a bolinha do globo: o `ScreencastSession` já escuta `Target.*`; falta um observador leve (sem screencast) por aba que emita "atividade" ao renderer.
- `packages/desktop-shell/src/renderer/shared/ui/SettingsMenuPopover.tsx` (itens do menu; o item "Agentes" é o exemplo a imitar), `WindowNavbarControls.tsx`, `renderer/features/task-tabs/hooks/useShellOverlays.ts` (estado de modais; `agentsOpen` é o exemplo), `renderer/features/agents/components/AgentsCenterModal.tsx` (modal no estilo "status line" que ela aprovou, com blocos arredondados por dentro).
- Exemplo de feature main+IPC+bootstrap a imitar: `main/features/agents/` + `bootstrap/buildAgents.ts` + `shared/contracts/agents-ipc.ts` + `preload/index.ts`.
- Docs: `docs/navegador-integrado.md`, `docs/claude-terminal-mcp.md`. Plano da feature anterior: `../planos/PLANO-navegador-integrado.md`.

## Decisões já tomadas (não re-perguntar)

- Local: item **"Ferramentas"** dentro do menu de Configurações; abre um modal que lista as ferramentas (MCPs) do Claude do Bento: `bento-ide` e `bento-browser`, cada um com descrição das tools e do objetivo.
- Toggle **bento-browser**: ligado = sobe o Chromium headless da aba, injeta o MCP `bento-browser`, globo visível; desligado = nada disso.
- Toggle **"bloquear navegadores concorrentes"** (separado, com descrição): passa `--disallowedTools` para `mcp__playwright` e `mcp__claude-in-chrome` no comando do Claude **só do Bento**. Motivo: numa sessão real o Claude usou o Claude in Chrome (ferramentas `tabs_context_mcp`, `browser_batch`) em vez do `bento-browser`. Fora do Bento nada muda. **Antes de implementar, confirme na doc oficial do Claude Code a sintaxe de padrão MCP aceita em `--disallowedTools`** (nome do servidor `mcp__<server>` vs curinga) — não chute.
- **Bolinha no globo** quando o Claude abre ou navega uma página (não abrir o painel sozinho).
- Orientação do `--append-system-prompt` (`IDE_GUIDANCE`) melhorada para **todas** as ferramentas, não só o navegador: carregar as ferramentas do servidor de uma vez no primeiro uso, juntar ações numa chamada só, e antes de abrir `localhost` conferir com um `curl` rápido se o servidor está de pé.
- Persistir as escolhas em `~/.config/bento` (ex.: `tools-settings.json`, mesmo padrão de leitura a cada uso do `JsonFileClaudeAccountRepository`), lidas no `prepare` do launcher. Mudanças valem para o próximo Claude da aba: avisar na UI que precisa reiniciar o Claude (botão ↺ ao lado do CLI).
- Visual: seguir o design do app (fundo `#181a1f`/cabeçalho `#1b1d23`, bordas `white/[0.08]`, `rounded-md`, `text-[11px]`, ícones lucide); modais no estilo do Code Review/Central de Agentes com elementos internos arredondados. Ela não gosta de visual "muito IA" (chips coloridos, badges, textos de status desnecessários).
- Já existentes e estáveis (não refazer): chat do Bento desligado (`BENTO_CHAT_ENABLED=false`); botão Terminal só ícone; botão "CLI"; botão ↺ reinicia o Claude da aba; Central de Agentes só com "ativos"; painel Navegador com barra de endereço editável, X para parar e ▶ para iniciar.

## Onde o trabalho está agora

- Nada desta tarefa foi implementado.
- Estado verde: `yarn check:all` passa (136 testes + 1 skipped, 10 fitness), `yarn build` ok.
- Na máquina: contas do Bento em `~/.config/bento/claude-accounts.json` ("pessoal minha" = gmail, ativa; "msb" = MSBTEC, renomeada de "teste"). Há uma pasta solta sem login `~/.config/bento/claude-accounts/f4896274-...` (ela não autorizou apagar).
- As contas do Bento não têm MCPs de usuário/projeto; os concorrentes vistos numa sessão foram o Claude in Chrome (nativo do Claude Code) e possivelmente um "Playwright" de origem não confirmada (pedir `/mcp` se precisar).

## Próximo passo

1. Confirmar na doc oficial a sintaxe de `--disallowedTools` para servidores MCP inteiros.
2. Planejar (dev-workflow) e implementar: core-domain (tipo `ToolsSettings` + padrões), main (repositório JSON + IPC get/set + uso no `buildClaudeTerminal`/launcher + observador de atividade do navegador), preload/contrato, renderer (item "Ferramentas", modal com os dois toggles e descrições, bolinha no globo), nova `IDE_GUIDANCE`, testes unitários e de integração sem janela, docs.
3. Entrega curta: o que mudou, como verificou, e que ela precisa reiniciar o app e usar ↺ nas abas.
