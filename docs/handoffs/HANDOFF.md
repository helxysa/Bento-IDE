# Handoff — Bento IDE: vincular várias contas Claude a um Workspace e alternar pela Navbar

O Bento IDE é um app Electron (yarn workspace em `/home/heloysa/Documentos/projetos/copacabana`) com três pacotes: `packages/core-domain` (regras de negócio), `packages/desktop-shell` (main, preload e renderer React) e `packages/ide-workbench` (Theia 1.77.1 em uma `WebContentsView` por aba). Quem usa é a Heloysa, que conduz o trabalho pelo fluxo `/dev-workflow` (8 fases). A próxima tarefa é a feature de contas por Workspace descrita abaixo. Nenhum código dela foi editado ainda.

## Seu papel (não mude isso sozinho)

- Siga o fluxo `/dev-workflow` (pesquisa, causa-raiz, constitution, estratégias, tarefas com código, execução, 3 passadas de validação, entrega curta). Nesta feature a usuária já pediu para executar depois de planejar, então não precisa esperar aprovação do plano.
- Respostas no chat em minúsculo (código, caminhos e siglas mantêm a grafia), sem tabelas, passos curtos, perguntas só com título e pergunta. Arquivos, relatórios e commits usam grafia normal.
- Não faça commit nem push sem ela pedir. Nunca coloque `Co-Authored-By` nem atribuição ao Claude em commit, MR ou PR.
- Não abra a versão web do Theia; teste no app Electron real.
- Segredos: nunca repita chaves ou tokens vistos em arquivos dela (o `~/.claude/settings.json` tem uma chave do Redmine numa regra `Bash(curl …)`; já foi recomendado removê-la).
- Regras do repositório, aplicadas por ESLint e `tests/fitness`:
  - complexidade ≤ 10 por função e no máximo 250 linhas úteis por arquivo;
  - `core-domain` não pode importar `fs`, `path`, `electron` nem `react`;
  - features só se importam entre si pelo `index.ts`;
  - componentes React não chamam `window.bentoApi` direto (use hooks);
  - sem `any` explícito.

## Arquivos e comandos relevantes

Rodar da raiz `/home/heloysa/Documentos/projetos/copacabana`:

- `yarn check:all` — typecheck, lint, testes unitários (vitest) e fitness. Último resultado: 72 unitários e 10 de arquitetura passando.
- `yarn build && yarn build:ide` — build do desktop-shell e da extensão/bundle do Theia. Necessário antes do e2e e antes de a usuária testar.
- `XDG_CONFIG_HOME=/tmp/bento-e2e-cfg yarn test:e2e` — suíte Playwright `_electron` (7 testes, última rodada 7/7). O `XDG_CONFIG_HOME` é necessário porque o `electron-vite dev` dela conflita. Há uma falha intermitente conhecida em `code-review.e2e.spec.ts` e `antigravity-ux` que passa ao repetir; causa desconhecida.
- Não rode `sleep` em primeiro plano (a ferramenta bloqueia); espere com um loop `until` em segundo plano.
- Probes ad hoc do app real ficam no scratchpad `/tmp/claude-1000/s/524744282688/scratchpad/` (o `probe.cjs` lança o app com um repo temporário; copie e adapte).

Código de contas (já existente):

- `packages/core-domain/src/features/claude-accounts/` — domínio. Pontos principais:
  - `domain/ClaudeAccountPorts.ts`: `WorkspaceAccountBindingRepository`, com `getDefaultAccountId`, `getAllBindings`, `setDefaultAccountId` e `clearAccountBindings`.
  - `application/`: `ListClaudeAccountsUseCase`, `SetWorkspaceDefaultAccountUseCase`, `RemoveClaudeAccountUseCase` e `ResolveExecutionCredentialsUseCase`.
  - `ClaudeAccountDto.ts`: `ClaudeAccountsOverviewDto`, que hoje só tem `accounts` e `workspaceDefaults`.
- `packages/desktop-shell/src/main/features/claude-accounts/`:
  - `infrastructure/JsonFileClaudeAccountRepository.ts`: persiste em `claude-accounts.json`, escrita atômica com permissão 0600.
  - `infrastructure/ClaudeAccountRegistrySchema.ts`: schema zod (`version: 1`, `accounts`, `workspaceDefaults`, `activeSession`).
  - `infrastructure/ClaudeAccountRuntimeService.ts`: `executePrompt` (resolve as credenciais a cada execução), `resolveConnectedAccountIds`, `listAvailableModels`, `getAccountUsage`.
  - `infrastructure/ClaudeExecutionStrategy.ts`: monta os args do `claude -p`.
  - `infrastructure/ClaudeCliProcess.ts`: `defaultExecClaude`.
  - `infrastructure/ClaudeBinaryResolver.ts`.
  - `ipc/ClaudeAccountIpcController.ts`: canais `bento:claude-accounts:*`.
- `packages/desktop-shell/src/main/bootstrap/MainContainer.ts` — onde `ClaudeAccountRuntimeService` e o controller são instanciados.
- `packages/desktop-shell/src/shared/contracts/claude-accounts-ipc.ts` e `src/preload/index.ts` (bloco `claudeAccounts`) — contrato IPC e ponte `window.bentoApi`.
- `packages/desktop-shell/src/renderer/features/claude-accounts/hooks/useClaudeAccountsController.ts` — estado das contas no renderer (230 linhas, perto do limite); `components/ClaudeAccountsSettingsModal.tsx`, `AccountListItem.tsx`, `AddClaudeAccountForm.tsx`.
- `packages/desktop-shell/src/renderer/features/task-tabs/components/ProjectIdeShellPage.tsx` (280 linhas; cria `useClaudeAccountsController(workspace.id)` na linha ~45 e monta a Navbar via `WorkspaceTopChrome` com `rightSlot`) e `WorkspaceTopChrome.tsx`; `src/renderer/shared/ui/WindowNavbarControls.tsx` fica no `rightSlot`.
- Teste existente que cobre contas: `tests/e2e/claude-accounts.e2e.spec.ts` (E3) e os `*.spec.ts` ao lado dos arquivos de domínio e infraestrutura.

## Decisões já tomadas (não re-perguntar)

Fatos confirmados na investigação:

- Contas são globais (não por workspace). Cada conta OAuth tem seu diretório de config isolado, usado como `CLAUDE_CONFIG_DIR` no processo do CLI. Token de API fica no cofre `safeStorage` do Electron. O renderer nunca recebe o segredo.
- Hoje o vínculo por workspace é só um "padrão" por workspace (`workspaceDefaults[workspaceId] = accountId`). Não existe lista de contas vinculadas por workspace.
- A execução já fixa a identidade no início: o renderer manda `accountId` em cada `chat.sendMessage` e o main resolve as credenciais e o ambiente a cada `executePrompt`. Uma troca de conta não afeta processos já iniciados, e isso deve virar teste explícito.
- Lacunas a resolver: não há seletor na Navbar (o antigo foi removido); `selectActiveAccount` no hook não persiste o padrão do workspace; não há verificação de identidade na troca; a conta ativa ao reabrir é "padrão do workspace ou a primeira".
- Verificação oficial de identidade: `claude auth status --json` com `CLAUDE_CONFIG_DIR` apontando para o diretório da conta retorna `loggedIn`, `authMethod`, `email`, `configDirectory`, `loginExpiresAt`. Diretório inexistente retorna `loggedIn: false`. Não implemente leitura própria de credenciais.

Arquitetura escolhida (derivada dessa investigação):

1. Persistência: adicionar `workspaceLinks: Record<workspaceId, string[]>` ao schema com `default({})`, mantendo `version: 1` para compatibilidade. Workspace sem registro de vínculos significa legado: mostra todas as contas. O primeiro link ou unlink materializa a lista (base = todas as contas).
2. Domínio: acrescentar `getAllLinks` e `setLinkedAccountIds` ao port; casos de uso `LinkAccountToWorkspaceUseCase` e `UnlinkAccountFromWorkspaceUseCase`; se o desvinculado era o padrão, o padrão passa para a primeira restante ou `null`; `clearAccountBindings` também remove o id de todas as listas; `ListClaudeAccountsUseCase` devolve `workspaceLinks`. Um helper puro `resolveLinkedAccountIds(allIds, links, workspaceId)` no core-domain serve ao renderer também.
3. Troca com confirmação (main): novo canal IPC de troca `{workspaceId, accountId}` que (a) valida que a conta existe e está vinculada; (b) verifica a identidade, via `claude auth status --json` com o ambiente isolado da conta para OAuth, ou checando o segredo no cofre para token de API; (c) só se passar, persiste o padrão do workspace e a sessão ativa e devolve a identidade (e-mail, método); (d) se falhar, não persiste nada, preserva a conta anterior e devolve código de erro distinguindo "precisa autenticar" de "falha de verificação". Canais de vincular e desvincular junto.
4. Concorrência: cada execução usa o `accountId` enviado no momento do envio. A UI só troca a conta ativa depois da verificação concluir; trocas rápidas ignoram respostas antigas (guarda por contador de requisição). Durante a troca o composer continua usando a conta anterior.
5. UI na Navbar: novo componente `WorkspaceAccountSwitcher` no `rightSlot` (antes de `WindowNavbarControls`), com hook `useWorkspaceAccountSwitcher` (componentes não chamam `window.bentoApi`). Pílula com a conta ativa (e-mail se verificado) e ponto de status. O popover lista as contas vinculadas com estado (ativa, trocando, concluída, falha, precisa autenticar com ação "Entrar"), remover do workspace, vincular conta existente e "Adicionar conta" (abre o modal de contas existente). Seguir o visual do `NewTabBranchMenu`/popovers atuais, com `createPortal` se o menu for cortado por `overflow`.
6. Segurança: nada de tokens em logs ou no renderer; o IPC valida tudo com zod; não existe armazenamento próprio de credenciais.

## Onde o trabalho está agora

Esta sessão entregou e validou (`yarn check:all` e e2e 7/7), sem commit: ramos principais por projeto e worktrees a partir da branch; pastas extras compartilhadas entre worktrees; permissões do chat (`--permission-mode auto`); um chat independente por aba; feed de atividade ao vivo do Claude CLI e loader minimalista; correção de pastas e arquivos clicáveis no chat (resolução por sufixo, pasta revelada no explorador do Theia); seletor de modelos (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5, "Mais modelos", esforço via `--effort`); dica única nos pontos de turno; bullets alinhados; toggle de ações redesenhado; comandos de shell clicáveis que digitam no terminal da aba e botão "Executar" nos blocos bash.

A feature de contas por Workspace: só investigação concluída (acima). Nenhum arquivo foi editado para ela e não há seção dela no `../planos/PLANO.md`.

Pendências antigas que não são desta feature: causa do atraso ocasional ao abrir pastas no explorador do Theia (precisa da pasta lenta específica), causa de recarga ocasional do renderer, `node_modules` do projeto "boss" fica em `backend/` e `frontend/` (não é ligado automaticamente), `.claude/agents` fora da lista automática de compartilhamento.

## Próximo passo

1. Abrir uma nova seção no `../planos/PLANO.md` para esta feature com tarefas na ordem: contratos e tipos → domínio e casos de uso (com testes) → schema e repositório → verificação de identidade e canal de troca (com testes de falha preservando a conta) → IPC, preload e hook → componente da Navbar → e2e (duas contas fake, dois workspaces isolados, persistência após reiniciar, remoção do vínculo) → teste de que duas execuções simultâneas com contas diferentes recebem `CLAUDE_CONFIG_DIR` diferentes.
2. Executar as tarefas em ordem, validando com `yarn check:all` a cada uma, depois build e e2e.
3. Ao final, as 3 passadas de validação e a resposta curta no tom dela. Para a verificação real com o Claude CLI, usar um `CLAUDE_CONFIG_DIR` temporário, já que o login real da usuária não deve ser alterado.
4. Se a usuária disser que algo do desenho acima não é o que ela quer (por exemplo, remover do workspace versus apagar a conta), é decisão dela; o padrão assumido é "remover do workspace só desvincula, apagar a conta continua no modal de contas".
