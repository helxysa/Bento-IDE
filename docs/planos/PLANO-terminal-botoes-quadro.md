# Plano: terminal só terminal, botões com nome, Quadro dentro da IDE

## 1. Pedido
- Painel de baixo do Theia mostra só o terminal; X fecha, botão/atalho sempre abre (sem clique duplo).
- Botões Terminal, Navegador, Agentes e Quadro com ícone + nome (área de clique maior).
- Quadro abre abaixo da barra e das abas (navegação continua); o botão alterna: clicar de novo volta à aba de antes.
- Fora: Quadro aberto pelo cartão do workspace continua página inteira (lá não há abas); nada muda no Claude CLI do painel direito.

## 2. Pesquisa
- Toggle: `BentoWorkbenchContribution.ts:187` olha só `isExpanded('bottom')`.
- Botões: `IdeTabActionButtons.tsx`, `BrowserButton.tsx`, `AgentsButton.tsx`, `AgentBoardButton.tsx`, montados em `ClaudePanelActions.tsx`.
- Quadro: `App.tsx:47` troca a página inteira por `AgentBoardPage`; `useAgentBoardRoute.ts` esconde as views antes.
- Views do Theia por cima do renderer: modais escondem e restauram por `useShellOverlays.ts` (`restoreActiveView` chama `switchTab`).

## 3. Causa do "bug" do terminal
- X fecha o widget do terminal, mas o painel de baixo continua expandido e vazio; o próximo clique cai em `collapsePanel` (`BentoWorkbenchContribution.ts:188`). Outras views (Problemas, Saída) também caem nesse painel.

## 4. Regras
- C1 R27: arquivo > 220 linhas não cresce (`BentoWorkbenchContribution.ts` 268, `ProjectIdeShellPage.tsx` 233).
- C2 R3: componente não chama `window.bentoApi`.
- C3 R4: feature importa outra só pelo `index.ts`.
- C4 R11: regra nova com teste unitário.
- C5 R21/R22 + system design: `h-6`, `rounded-md`, borda `white/[0.08]`, texto `text-[11px] font-medium`, destaque violeta, sem `transition-*`.
- C6 R30: sem export sem uso.

## 5. Estratégia
- Terminal: decisão pura `terminalToggleAction` + classe `BentoBottomTerminal` (fora da contribution, C1) que também fecha o que não é terminal no painel de baixo e recolhe o painel quando o último terminal fecha.
- Botões: `ToolbarButton` em `shared/ui` (ícone + nome, `active`), usado pelos quatro.
- Quadro: estado local `useIdeBoard` no `ProjectIdeShellPage`; enquanto aberto, `useShellOverlays` não restaura a view (recebe `activeTabId` nulo) e trocar de aba fecha o quadro. `AgentBoardPanel` (quadro sem cabeçalho) reaproveitado pela página inteira.
- Descartada: manter rota no App e remontar a IDE por baixo (perde a barra/abas, é o comportamento atual).

## 6. Tarefas
- T1 `terminalToggle.ts` + spec; `BentoBottomTerminal.ts`; contribution delega.
- T2 `ToolbarButton` + quatro botões.
- T3 `AgentBoardPanel`, `useIdeBoard`, `IdeMainArea`, ligação no `ProjectIdeShellPage` e `App`.
- T4 `docs/system-design.md` (botões da barra com nome).

Rastreio: terminal → T1; botões → T2, T4; Quadro → T3.
