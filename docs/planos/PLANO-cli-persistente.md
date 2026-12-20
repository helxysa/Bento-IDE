# Claude CLI continua aberto ao voltar para a primeira página

## 1. Entender
Com o CLI aberto, ir para a lista de workspaces e voltar fechava o CLI. Esperado: continua aberto, do mesmo tamanho, mesma sessão e scroll.

## 2. Investigar
- Rotas: `App.tsx:58-71` monta `ProjectIdeShellPage` só com sessão ativa; "← voltar" (`ProjectIdeShellPage.tsx:53-57`) chama `hideViews` e `setActiveSession(null)`; o quadro de agentes troca da mesma forma (`App.tsx:47-57`). A página React desmonta.
- A view do Theia NÃO é destruída: `LruWebContentsViewPool.hideAll` (`:73-78`) só faz `setVisible(false)`; ao voltar, `activate` (`:38-64`) reaproveita a mesma view. Só o LRU (aba expulsa) destrói.
- O tmux continua: `prepare` → `ensureSession` faz `has-session` antes de criar (`TmuxCliSessionAdapter.ts:63-70`).
- O widget do terminal continua: `hide()` do Theia só recolhe o painel (`BentoClaudeTerminalContribution.ts:133-138`); `ensureTerminal` reaproveita o widget pelo id.
- Estado do painel: `terminalMode` era `useState(false)` em `useClaudeTerminalMode.ts`; a largura vem de `chatWidthPx` (`useState(420)`, `ProjectIdeShellPage.tsx:50`), e o `show()` do Theia sempre forçava `resize(widthPx)`.

## 3. Causa-raiz
Ao remontar, `terminalMode` voltava a `false` e o efeito mandava `visible:false`: o próprio Bento recolhia o CLI que estava vivo. E mesmo com o CLI à vista, cada `show()` forçava a largura do chat (420 de novo após remontar), apagando o tamanho arrastado.

## 4. Estratégia
Manter a view viva já é o que acontece (custo zero de memória extra). Falta só não perder o estado: guardar o modo fora do React, por workspace + projeto, e o Theia parar de forçar a largura quando não precisa. Descartado persistir layout do Theia por workspace: as views já são por aba e continuam vivas.

## 5. Mudança
- `renderer/features/task-tabs/model/claudePanelMemory.ts`: modo por `workspaceId:projectId` (nunca vaza entre workspaces/projetos). Mesmo escopo do comportamento anterior (o modo valia para o projeto todo ao trocar de aba).
- `useClaudeTerminalMode.ts:38-67`: o modo vem da memória; pedido antes de as abas carregarem (Central de Agentes) fica pendente e vale ao surgir o escopo.
- Theia `claudePanelWidth.ts`: não força a largura quando o painel já está nela (a regra foi refeita na rodada da largura, abaixo).

## 6. Testes
- `claudePanelMemory.spec.ts` (5): guarda/devolve, sem vazar entre workspaces e projetos, sem escopo não grava.
- Sem harness de hook (não há `@testing-library`); não adicionei dependência.

## 7. Fora / não verificado
- Não verificado na janela (sem ok para abrir Electron): o fluxo voltar → entrar.
- A largura do drawer do chat (`chatWidthPx`) ainda volta a 420 ao remontar: está no `ProjectIdeShellPage.tsx`, que outra sessão está mexendo (231 linhas, FF-16); não toquei.
- Aba expulsa pelo LRU ou app reiniciado: a view do Theia é recriada; o tmux é reanexado, mas o scroll anterior do widget se perde (o do tmux fica).

# Rodada 2: painel do CLI diminuía ao trocar de aba e clicar

## Sintoma
Com o CLI aberto, ela aumenta o painel, troca de aba do Bento e, ao clicar para focar no CLI, o painel diminui.

## Investigação (arquivo:linha)
- Cada aba do Bento tem o próprio Theia (backend em porta própria, `TheiaBackendProcessManager.ts:107`; view própria, `LruWebContentsViewPool.ts:47-58`). Painel, largura e `lastPanelSize` são por aba; nada era compartilhado.
- O Bento mandava sempre a largura do chat (`chatWidthPx = useState(420)`, `ProjectIdeShellPage.tsx:50`, via `useClaudeTerminalMode`), sem saber a largura real.
- Theia: `SidePanelHandler.refresh` restaura `lastPanelSize`, que só é atualizado ao recolher; arrastar o divisor não atualiza (`@theia/core/lib/browser/shell/side-panel-handler.js:456-500`). `resize()` com o painel escondido só grava `lastPanelSize` (`:521-528`).
- Foco: `onActiveChanged`/`markAsCurrent` (`application-shell.js:1063`, `theia-dock-panel.js`) só marcam a aba, não redimensionam; o Bento também não reage a foco para largura (único `focus` no renderer é o de contas, `useClaudeAccountsController.ts:108-115`).
- O `show()` aplicava `resize` e de novo num `requestAnimationFrame` (`BentoClaudeTerminalContribution.ts`): numa view recém-mostrada o quadro seguinte pode só sair na próxima interação, por isso o encolhimento aparecia "ao clicar".

## Causa-raiz
A largura não tinha fonte única: cada aba tinha a sua (420 ou uma antiga) e o Bento pedia a largura do chat. Ao trocar de aba, a outra aba aplicava a largura dela (menor), e isso ficava visível no primeiro quadro após o clique.

## Correção
- Fonte única: última largura real do painel por workspace + projeto, no Bento (`model/claudePanelMemory.ts`: `rememberPanelWidth`, `panelWidthToRequest`). Primeiro uso: a padrão.
- Theia mede a largura real em todo resize (ResizeObserver no painel, só com o CLI à vista e sem animação, 200 ms após parar) e avisa pelo preload da view (`window.bentoClaudePanel.reportWidth`, canal próprio `shared/contracts/claude-panel-ipc.ts`).
- Main: `ClaudePanelWidthIpcController` valida a largura com zod e pega a aba do remetente (nunca do payload); repassa à barra do Bento. O hook só aceita aviso da aba ativa.
- Ao mostrar/trocar de aba o Theia aplica a largura pedida só se a real for diferente (tolerância 2 px); foco não passa por aqui. Sem laço: aviso igual ao último não é reenviado nem muda o estado.

## Testes
- `claudePanelMemory.spec.ts` (+5): primeiro uso usa o padrão; trocar de aba/focar/voltar pede a última; a última vence; medida repetida/zero/sem escopo não muda; sem vazar entre workspaces/projetos.
- `claudePanelWidth.spec.ts` (6): fechado aplica; outra largura aplica a do projeto; já certa não mexe; reabrir usa a última; aviso só de medida nova.
- `ClaudePanelWidthIpcController.spec.ts` (3): aba do remetente, view sem aba ignorada, payload inválido ignorado.

## Não verificado
- Na janela (sem ok para abrir Electron): arrastar, trocar de aba, clicar. O efeito do `requestAnimationFrame` atrasado é hipótese forte, mas não foi reproduzido.
- Largura não sobrevive a reiniciar o app (guardada em memória do processo da barra).
