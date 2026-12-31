# Tags nas abas e criar aba pela lateral

> Execução nesta sessão (superpowers:executing-plans), com `validador-plano` nos pontos de checagem.

**Objetivo:** pôr tags cadastradas nas abas, mostradas como `[feat] nome` sem contar no nome, e criar/renomear abas pela lateral.

**Arquitetura:** a tag é um campo da aba (`tag?: string`), separado do título. O catálogo de tags fica no `localStorage` do shell. Menu de contexto único (barra e lateral). O "+" da lateral pede o nome ali mesmo e entrega o pedido ao "+" da barra, que já sabe perguntar base/repositórios.

## Spec (decidido na conversa)
Pedido: identificar tarefas por tags já cadastradas, pôr numa aba de forma simples, aparente e sem esconder o nome; `+` ao lado do nome da workspace para criar aba, escrevendo ali.

Caminhos: A) etiqueta embaixo do nome; **B) `[feat] nome` na mesma linha (escolhido por ela)**; C) só cor. Decidido por ela: sem a bolinha de sessão na lateral; tag sem cor, fácil de ler.

Proposto e não vetado: uma tag por aba, catálogo vale para todas as workspaces; botão direito abre as tags, com criar e apagar; o `+` de outra workspace entra no último projeto usado; projeto que pede base abre o menu do `+` de cima.

Escolhas minhas: a bolinha da barra de cima fica; catálogo começa com `feat`, `fix`, `improv`; nome digitado como `feat: x` ou `[feat] x` com tag do catálogo vira tag + `x`; pôr uma tag numa aba chamada `feat: x` tira o prefixo; o nome é escrito **antes** de a aba nascer (nomear depois perderia o foco para a view nativa); Enter vazio cria `Aba N`; renomear na lateral por botão direito ou F2 (duplo clique troca de aba no primeiro clique).

Fora: cor de tag, várias tags, filtrar por tag, tag no Quadro e no MCP, renomear o texto de uma tag do catálogo, fechar aba pela lateral.

## Regras globais
- R8/R27: `.tsx` ≤120 linhas, função ≤60, ≤4 parâmetros; `preload/index.ts` (220 linhas úteis) não pode crescer.
- R3: `.tsx` não chama `window.bentoApi`. R4: feature importa outra pelo `index.ts`; o que as duas usam vai em `renderer/shared`.
- R30: sem export sem uso; por isso há um commit só, no fim.
- system-design: `text-[11px]`, fundo `#181a1f`/`#1b1d23`, linhas `white/[0.08]`, `FOCUS_RING`, área de clique ~32px, popover em portal com `useCoverView`.
- Tag: 1 a 12 caracteres, sem espaço nas pontas, sem `:` `[` `]`. Catálogo: até 20, sem repetidas (ignorando maiúsculas).

## Review Focus
1. `registry` de abas antigo (sem `tag`) → carrega igual.
2. Título que é só `feat:` → a tag entra e o título não fica vazio.
3. `localStorage` com lixo → catálogo padrão.
4. `+` em projeto sem aba nenhuma → nasce uma aba só, não duas.
5. Enter durante composição de acento (`isComposing`) → não cria nem salva.

## Tarefa 1: domínio
**Arquivos:** novo `core-domain/src/features/task-tabs/domain/TaskTabTag.ts` (+spec); `TaskTab.ts`, `OpenTaskTabUseCase.ts`, novo `application/SetTaskTabTagUseCase.ts` (+spec), `index.ts`; `agents/application/{AgentsDto,ListAgentsOverviewUseCase}.ts`.
**Produz:** `cleanTabTag(raw): string | null`; `splitTaggedTitle(title, catalog): { tag: string | null; title: string }`; `stripTagPrefix(title, tag): string` (nunca devolve vazio); `TaskTabSnapshot.tag?`; `TaskTab.applyTag(tag | null)`; `SetTaskTabTagUseCase.execute({ tabId, tag })`; `OpenTaskTabInput.tag?`; `AgentNodeDto.tag?`.
- [ ] Testes: `cleanTabTag(' [Feat]: ')` = `'Feat'`, vazio/13 chars = null; split de `feat: x`, `[feat] x`, `FEAT:x`, `foo: x` (fora do catálogo, fica); `applyTag('feat')` em `feat: x` → título `x`; em `feat:` → título mantém; `applyTag(null)` remove do snapshot; abrir com `tag` grava; overview repassa `tag`.
- [ ] Falha, implementa, passa.

## Tarefa 2: main, contrato e preload
**Arquivos:** `TaskTabRegistrySchema.ts`, `taskTabIpcSchemas.ts` (`openSchema.tag`, `setTagSchema`), `shared/contracts/task-tabs-ipc.ts` (`SET_TAG`, `setTag(tabId, tag | null)`, `NewTabChoice` ganha `title` e `tag`), `TaskTabIpcController.ts`, `bootstrap/buildTaskTabs.ts`, novo `preload/tabTitleBridge.ts` (`rename` + `setTag`, espalhado no `index.ts`).
- [ ] Testes: registro sem `tag` carrega e com `tag` persiste (`JsonFileTaskTabRepository.spec`); canal `SET_TAG` chama o use case (`TaskTabIpcController.spec`).
- [ ] Falha, implementa, passa. **Checagem: `validador-plano`.**

## Tarefa 3: catálogo, etiqueta e menu (renderer/shared)
**Arquivos:** novos `shared/ui/tabTags.ts` (+spec), `TabTagLabel.tsx`, `TabMenu.tsx` (+spec), `TabNameInput.tsx` (+spec, extraído do `TabTitleInput` de `PillTabItem.tsx`).
**Produz:**
- `tabTags(): string[]`, `addTabTag(raw): string | null`, `removeTabTag(tag)`; chave `bento.tabTags`.
- `TabTagLabel({ tag })`: texto `[tag]`, `shrink-0 font-semibold text-zinc-100`.
- `TabMenu({ position: {x, y}, tag, onRename, onSetTag(tag | null), onClose })`: portal, `role="menu"`, cobre a view; "Renomear", uma linha `menuitemradio` por tag (clicar na marcada tira), `×` apaga do catálogo (não muda abas), campo "Nova tag" (Enter cria e aplica). Fecha com Esc ou clique fora; foco no primeiro item ao abrir; setas sobem e descem.
- `TabNameInput({ initial, label, testId, placeholder?, onDone(value | null) })`: Enter e sair do campo confirmam, Esc dá `null`, chama `onDone` uma vez, `maxLength` 40, para a propagação das teclas, ignora Enter com `isComposing`.
- Posição do menu presa à janela (função pura no `anchoredPopover.ts`, se `popoverBox` não servir).
- [ ] Testes: persistência, lixo, limite e repetida; menu aplica, tira, cria e apaga; input confirma uma vez e ignora composição.
- [ ] Falha, implementa, passa.

## Tarefa 4: barra de cima
**Arquivos:** `PillTabItem.tsx`, `RoundedTmuxTabBar.tsx`, `ProjectIdeShellPage.tsx`, `useTaskTabsController.ts`.
**Produz:** `controller.setTabTag(tabId, tag | null): Promise<void>`; `renameTab` passa a separar `feat: x` pelo catálogo (tag + título); `PillTabItem` ganha `onSetTag`; `tabsKey` inclui a tag.
- `[tag]` antes do nome (o nome mantém o `max-w` de hoje); botão direito e Shift+F10 abrem o `TabMenu`; a dica diz "Botão direito: tags".
- [ ] Testes (`PillTabItem.spec`): mostra `[feat]`; botão direito abre o menu; renomear com `feat: x` manda tag e título.
- [ ] Falha, implementa, passa.

## Tarefa 5: lateral
**Arquivos:** `SidebarTabRow.tsx`, `SidebarProject.tsx`, `SidebarWorkspace.tsx`, `WorkspaceSidebar.tsx`, `sidebarHint.ts`, novo `agents/hooks/useSidebarEditing.ts` (+spec), novo `shared/ui/newTabRequest.ts` (+spec); `ProjectIdeShellPage.tsx`, `useTaskTabsController.ts`, `useProjectTabsBootstrap.ts`, `NewTabBranchMenu.tsx`, `useEnvironmentRepositories.ts`.
**Produz:**
- `newTabRequest.ts`: `requestNewTab({ projectId, title?, tag? })`, `takeNewTabRequest(projectId)`, `useNewTabRequested(): number` (muda a cada pedido). Um pedido por vez; o último vence.
- `useEnvironmentRepositories` devolve `null` enquanto carrega, para o pedido não criar aba sem perguntar os repositórios.
- `NewTabBranchMenu` recebe `ready` (abas carregadas): com pedido do projeto, roda o mesmo caminho do clique e junta `title`/`tag` à escolha; menu fechado sem escolha descarta.
- Projeto sem aba: o bootstrap consome o pedido e cria a aba única com `title`/`tag`.
- `WorkspaceSidebar` ganha `onSetTag(tabId, tag)`, `onRename(tabId, title)` e, depois deles, refaz a consulta.
- Linha do workspace: botão `+` (`Nova aba em <nome>`, `sidebar-new-tab-<id>`, `h-8 w-6`), desabilitado sem projeto; abre o workspace e mostra o campo "Nome da aba" no fim da lista dele. Enter: `onSelect` do projeto (atual, ou o último usado) e `requestNewTab`. Esc: nada. Sair do campo vazio: nada; com texto: cria.
- Linha da aba: sem bolinha; `[tag]` + nome; botão direito abre o `TabMenu`; F2 ou "Renomear" troca o nome pelo `TabNameInput`.
- [ ] Testes: sem bolinha; `[feat]` na linha e na dica; `+` abre o campo e Enter pede a aba com tag e título certos; Esc não pede; pedido é consumido uma vez; `.fitness` de 32px continua verde.
- [ ] Falha, implementa, passa. **Checagem: `validador-plano`.**

## Tarefa 6: regras e entrega
**Arquivos:** `docs/constitution.md` (R62: sem bolinha na lateral; regra nova: tags e criação pela lateral), `docs/system-design.md` (seção Lateral e tag), `tests/fitness/workspace-sidebar.fitness.spec.ts` (`sidebar-new-tab-` com 32px de altura; sem `bg-emerald` na linha da lateral).
- [ ] `yarn check:all` e `yarn build` verdes.
- [ ] Commit `feat: tag tabs and create them from the sidebar`, sem atribuição; push; CI verde; fast-forward da `main` (R24: se não der, parar e perguntar).
- [ ] Prova no app: ela testa no app instalado (não abro janela sem o ok dela).

## Revisão do plano (achados)
Valem sobre as tarefas acima quando houver conflito.

Aceitos:
- **Um consumidor só do pedido do `+`:** o `NewTabBranchMenu` (hook próprio, R27; `setOpen(true)`), e só quando o bootstrap do projeto pedido terminou, troca de aba inclusa (`readyProjectId`), e os repositórios carregados são daquele projeto. O bootstrap, com pedido pendente, não cria a aba automática. Projeto vazio que pede base também pergunta. Pedido vence em 10 s ou é trocado pelo seguinte.
- **Campo do `+`:** só Enter cria e Esc cancela; sair do campo não faz nada (a pré-carga por hover rouba o foco por um instante). Renomear mantém o comportamento da barra (sair confirma).
- **`TabMenu` fora da linha** (irmão dela), para clique e Espaço não selecionarem a aba. O campo de renomear substitui o `<button>`.
- **Uma gravação só:** `setTag(tabId, tag, title?)`. Some `stripTagPrefix`: o renderer usa `splitTaggedTitle` pelo catálogo (tira qualquer prefixo cadastrado; título nunca fica vazio; renomear sem prefixo mantém a tag). `TaskTab.applyTag` só grava o campo.
- "Sem tag" no menu quando a aba tem tag (mesmo apagada do catálogo). Tag repetida aplica a existente; limite de 20 mostra aviso; catálogo `[]` continua vazio; tag inválida no registro descarta só o campo.
- "Renomear tarefa": a branch continua levando a tag (`taskBranchName` recebe `tag: título`), como hoje; `feat: x` digitado ali também vira tag.
- Nome vazio ou só `feat:` omite o título (`Aba N`). Workspace sem último projeto usa o primeiro; com 2+ pastas o campo diz em qual.
- Lateral: recuo das abas fica em 42px (ruling: 30px deixava a aba menos recuada que o nome do workspace; ela mesma aceitou o corte no exemplo); pedido do `+` vence em 60 s, não 10; tag em `font-medium`; a dica diz "Claude rodando"; `+` com `h-8` literal; `preload` mantém o `branches` do `rename`; renomear e marcar passam pelo controller.
- Quadro (`AgentNode`) mostra a tag.
- Testes: o vitest é `node`, sem DOM. Teclas, menu e pedido saem como funções puras; marcação por `renderToStaticMarkup`.
- Deixar de fora do commit os docs que já estavam modificados ou sem rastreio.

Recusados:
- Duas entregas: os dois pedidos são pequenos o bastante para um commit; ela testa uma vez.
- Tag no `list_tabs` do MCP: as ferramentas acham aba pelo nome.
- Converter sozinho as abas `feat: x` antigas: viram tag quando ela marcar.
