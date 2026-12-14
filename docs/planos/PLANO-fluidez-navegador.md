# Fluidez das abas, hover e navegador da IA

## 1. Pedido
- Trocar de aba não pode recarregar a IDE depois do primeiro carregamento.
- Hover sem sensação de atraso.
- Navegador: a IA nunca pode ficar sem alcance (ECONNREFUSED na porta da aba) e, quando a IA usar o navegador, a aba Navegador abre sozinha.
- Fora: interação manual dentro da aba Navegador; hover do próprio Theia.

## 2-3. Causas (com evidência)
- Recarregar: só 3 views do Theia vivas no app inteiro (`LruViewSlotPolicy.ts:1`); a 4ª aba destrói a mais antiga (`LruWebContentsViewPool.ts` `destroyView`) e a volta faz `loadURL` do zero. Ela tem 11 abas.
- Hover: `transition-colors` (150 ms do Tailwind) em 47 itens clicáveis, `transition-opacity` nos botões que aparecem no hover.
- Navegador: porta da aba = 39300+offset, mas `nextFreeDebugPort` depende da ordem de abertura nesta execução (`BrowserPreviewRegistry.ts` `entryFor`). Evidência ao vivo: Claude da aba 4cd0 subiu 13:14 com 39341 (`ps`), o Bento reiniciou 13:22, a mesma aba ganhou 39340 (`ss` e `mcp/4cd0….json`). Mesmo caso: MCPs em 39321 e 39302, proxies em 39320 e nenhum no 39300. Além disso o proxy só é reservado quando o CLI da aba é aberto: Claude vivo de aba não visitada fica sem porta.
- Também: `entryFor` sem trava por aba: duas chamadas juntas criam dois proxies.

## 4. Regras
C1 R1 domínio puro · C2 R8/R27 tamanho (Pool não cresce, baseline 236) · C3 R11 teste junto · C4 R12 portOffset exclusivo · C5 R14 só 127.0.0.1 · C6 R20 pool limitado (FF-05) · C7 R21/R29 system design · C8 R23 sem janela · C9 R30 sem export sem uso.

## 5. Estratégias escolhidas
- Abas: teto 6 views vivas; com pouca memória livre (`os.freemem()` = MemAvailable < 1,5 GB) volta a 3, despejando uma por troca. Alternativas descartadas: teto fixo maior (sem guarda, repete o travamento) e congelar view (Electron não descarta view).
- Hover: tirar `transition-colors`/`transition-opacity` do renderer + FF-27 impede voltar.
- Porta: porta preferida = a já gravada no `--mcp-config` da aba; na abertura do Bento reserva a porta de toda aba com Claude vivo; trava por aba no `entryFor`.
- Auto-abrir: conexão do MCP no proxy da aba (só o Claude usa o proxy; a aba Navegador e o observador vão direto) abre a aba Navegador naquela view, sem roubar foco e sem trocar a aba do editor se ela já está aberta.

## 6. Tarefas
- T1 LruViewSlotPolicy com limite dinâmico + spec + FF-05 + MainContainer.
- T2 remover transições de hover + FF-27 + system-design.
- T3 IdeMcpRuntime.readBrowserPort + registry (storedPort, trava, restore, onAgentConnect) + bootstrap restore + specs.
- T4 Pool `openBrowserTab(tabId?, auto)` + BentoBrowserContribution modo automático.
- T5 docs (navegador-integrado.md).

## 8. Validação
- Passada 1 (mecânica): `yarn check:all` verde (338 unitários + 1 pulado, 39 fitness), `yarn build` e `yarn build:ide` sem erro; nenhum Chromium/porta de teste sobrando. FF-16 pegou `buildClaudeTerminal` > 60 linhas e o registro > 220: corrigido (função `buildIdeTools`, arquivo `BrowserTabEntries.ts`); o Pool caiu para 219 linhas e saiu da lista de grandes.
- Passada 2 (requisitos): recarregar → `LruViewSlotPolicy.spec.ts` + FF-05; hover → FF-27 (0 ocorrências); porta → `BrowserTabEntries.spec.ts`, `BrowserPreviewRegistry.spec.ts` (restore na porta gravada, reserva simultânea, aviso de conexão), `IdeMcp.spec.ts` (leitura da porta, arquivo quebrado); auto-abrir → aviso testado até o `onAgentConnect`; a parte do Theia não foi vista na janela (R23).
- Passada 3 (revisão): diff relido; R1 ok (domínio só recebe função de limite), R12 offset 2010-2012 exclusivo, R14 só 127.0.0.1, R27 ok, R29/R21 sem cor nova, sem segredo no diff.

## Fora / sugestões
- (Resolvido depois) Claude vivo com porta antiga: o Bento lê a porta real do MCP filho em `/proc` e abre também essa porta (apelido do mesmo navegador). Sem ↺.
- Com 6 views quentes, até 6 abas ficam como "background": o Claude parado delas não é encerrado pela hibernação de 2h (antes eram 3).
- Aba Navegador aberta automaticamente numa aba do Bento que está em segundo plano transmite a página mesmo sem estar à vista.
