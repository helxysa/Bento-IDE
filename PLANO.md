# PLANO - Branches principais + worktrees por branch + symlinks seguros

## Fase 1 - Pedido (3 frases)
O usuário escolhe, ao vincular uma pasta, quais branches são suas principais (lista completa, sem nomes fixos, múltipla escolha, salva por projeto).
Ao criar nova aba, a IDE oferece essas branches e cria a worktree a partir da escolhida; sem branches configuradas, o fluxo atual não muda.
Dependências pesadas (`node_modules`, `.venv`) são reaproveitadas por symlink só quando seguro.
Fora do escopo: mexer na aba raiz (1ª aba continua sendo a pasta do projeto), cache de build (`.next`, `dist`, `.vite`), clonar dependências.

## Fase 2 - Pesquisa (fatos confirmados)
- Vínculo: `AttachProjectFolderUseCase` (core-domain/features/workspaces/application) é chamado por `WorkspaceIpcController.ts` no canal `PICK_AND_ATTACH_PROJECT`; hoje anexa direto, sem passo extra. Renderer: `useWorkspacesController.ts:75` `pickAndAttachProject`.
- Projeto: `Project` (domain/Project.ts) só tem `id, name, path, createdAt`. Persistência: `JsonFileWorkspaceRepository` valida com zod em `WorkspaceRegistrySchema` (`version: 1`). É o lugar certo da config por projeto.
- Aba: `OpenTaskTabUseCase.execute` calcula `isRootTab = existingTabs.length === 0` e chama `WorktreeGateway.provision({projectRootPath, projectSlug, tabSlug, isRootTab})`. Aba guarda `workspaceDirectory` e `branchName` (TaskTab.ts), então a associação aba->worktree já existe.
- Worktree: `GitCliWorktreeAdapter.provision` roda `git worktree add -b bento/<tabSlug> <dir> HEAD`. A base hoje é sempre `HEAD`. Já existe `copyEnvFiles` e `linkDependencyDirs` (symlink de `node_modules` e `.venv`, sempre a partir da raiz do projeto e sem nenhuma checagem; usa tipo `'dir'`, que falha sem admin no Windows). Já exclui via `.git/info/exclude`.
- UI: botão "+" chama `openNewTab()` em `useTaskTabsController.ts:59` sem parâmetros; ao entrar no projeto sem abas ele também chama `openNewTab()` (1ª aba = raiz).
- Remoção segura de worktree: `remove` só atua dentro de `worktreesRoot`; testes FF-06 e `GitCliWorktreeAdapter.spec.ts` cobrem isso e não podem quebrar.
- Estrutura: nenhuma lógica de listar branches existe. Reaproveitar o padrão de gateway (porta no domain, adapter git CLI em `main/features/.../infrastructure`).

## Fase 3 - Bug/causa
n/a (feature). Risco encontrado na pesquisa: o symlink atual liga `node_modules` da raiz mesmo que o lockfile da branch escolhida seja diferente, o que corrompe as duas worktrees ao rodar `npm install`.

## Fase 4 - Regras do projeto
- C1 core-domain não importa fs/path/electron/react (eslint.config.mjs, `no-restricted-imports`).
- C2 máx. 250 linhas úteis por arquivo e complexidade <= 10 (eslint + FF-03).
- C3 features só importam outras via `index.ts` (FF-02).
- C4 nada de `any` explícito (FF-03).
- C5 remoção de worktree suja continua protegida (FF-06, worktree-safety).
- C6 validação IPC com zod e respostas `IpcResponse` (padrão dos controllers).
- C7 UI minimalista, em pt-BR, sem cores gratuitas (pedido anterior da Heloysa).

## Fase 5 - Estratégias
A) Config no `Project` + porta `GitBranchGateway` + `baseBranch` no `provision` (escolhida).
B) Config num arquivo novo por projeto fora do registry. Duplica persistência; descartada.
C) Fazer tudo no renderer chamando git via IPC genérico. Quebra a camada de domínio; descartada.
Symlink: política `SharedDependencyLinker` com whitelist (`node_modules`, `.venv`), exige manifesto/lockfile idêntico entre origem e worktree, usa `junction` no Windows, origem = checkout da branch base se existir, senão raiz.
Reversão: tudo opcional; `mainBranches: []` = fluxo antigo. Reverter = apagar o campo.

## Fase 6 - Tarefas

### T1 - Domínio: branches principais no Project
Regras: C1, C2, C4. Arquivos: `workspaces/domain/Project.ts`, `WorkspaceRegistrySchema.ts` (main), `Workspace.ts`.
- `ProjectSnapshot` ganha `readonly mainBranches: ReadonlyArray<string>`; `rehydrate` usa `snapshot.mainBranches ?? []` (arquivos antigos continuam válidos); zod: `mainBranches: z.array(z.string().min(1)).default([])`.
- `Project.withMainBranches(names)` retorna novo Project com nomes aparados e sem duplicados.
- `Workspace.updateProjectMainBranches(projectId, names)` (erro `ProjectNotFoundError` se não existir).
Aceite: snapshot antigo sem o campo carrega com `[]`; duplicados e vazios removidos; teste unitário em `Project.spec.ts`.

### T2 - Domínio: listar branches e salvar escolha
Regras: C1, C3. Arquivos: `workspaces/domain/GitBranchGateway.ts` (criar), `application/ListProjectBranchesUseCase.ts`, `SetProjectMainBranchesUseCase.ts`, `index.ts`.
```ts
export interface BranchInfo { readonly name: string; readonly isCurrent: boolean; readonly isRemoteOnly: boolean; }
export interface GitBranchGateway { listBranches(projectPath: string): Promise<ReadonlyArray<BranchInfo>>; }
```
`ListProjectBranchesUseCase.execute({workspaceId, projectId})` devolve `{ branches, saved }` onde `saved` marca quais salvas ainda existem e quais sumiram (`missing: string[]`). `SetProjectMainBranchesUseCase` salva e devolve `WorkspaceDto`.
Aceite: teste com gateway em memória cobre branch salva removida e repositório sem git (lista vazia).

### T3 - Infra: adapter de branches
Regras: C2, C5. Arquivo: `main/features/workspaces/infrastructure/GitCliBranchAdapter.ts`.
`git for-each-ref --format=%(refname)|%(HEAD) refs/heads refs/remotes`, ignora `*/HEAD`; nome remoto = remove o prefixo `<remote>/`; `isRemoteOnly` quando não existe local de mesmo nome; sem git ou sem commit: `[]`.
Aceite: spec em repo temporário com `main`, `dev` e uma branch só no remoto.

### T4 - IPC e bridge
Regras: C6. Arquivos: `workspaces-ipc.ts`, `WorkspaceIpcController.ts`, `preload/index.ts`, `MainContainer.ts`.
Canais `LIST_PROJECT_BRANCHES` e `SET_MAIN_BRANCHES` (zod: `workspaceId`, `projectId`, `branches: string[]`).

### T5 - Worktree a partir da branch escolhida
Regras: C1, C2, C5. Arquivos: `WorktreeGateway.ts`, `OpenTaskTabUseCase.ts`, `GitCliWorktreeAdapter.ts`, `task-tabs-ipc.ts`, `TaskTabIpcController.ts`.
- `OpenTaskTabInput.baseBranch?: string` -> `ProvisionWorktreeRequest.baseBranch?: string`.
- Adapter resolve o ponto de partida: local `refs/heads/<b>` existe => `<b>`; senão remoto `refs/remotes/<remote>/<b>` => `<remote>/<b>`; senão lança `Error('Branch base "<b>" não existe mais. Reconfigure as branches principais.')` (nada de fallback silencioso). Sem `baseBranch` => `HEAD` (igual hoje).
- Sempre cria branch nova `bento/<tabSlug>`, então "branch já usada em outra worktree" não conflita.
- Aba raiz continua sem worktree e sem pergunta.
Aceite: teste de adapter: worktree criada de `dev` contém o arquivo que só existe em `dev`; branch inexistente retorna erro claro e não cria pasta; sem `baseBranch` o comportamento atual passa nos testes existentes.

### T6 - Symlinks seguros
Regras: C2, C5. Arquivo novo: `main/features/task-tabs/infrastructure/SharedDependencyLinker.ts`; `GitCliWorktreeAdapter.ts` passa a delegar.
Política:
- Whitelist fixa: `node_modules` (manifestos `package-lock.json|yarn.lock|pnpm-lock.yaml|package.json`) e `.venv` (manifestos `requirements*.txt|poetry.lock|uv.lock|pyproject.toml`). Nada de `.next`, `dist`, `.vite`, `build` (estado próprio de cada worktree).
- Origem: checkout que está na branch base (via `git worktree list --porcelain`), senão raiz do projeto.
- Só liga se os manifestos existentes forem byte a byte iguais (hash sha256) entre origem e nova worktree; senão não liga e devolve o motivo (`'lockfile diferente'`).
- Nunca liga se o destino já existe; usa `junction` no Windows e `dir` nos demais.
- Registra em `info/exclude` (já existe) e devolve `{ linked: string[], skipped: {name, reason}[] }`.
Aceite: teste com lockfile igual => link criado e aponta pra origem; lockfile diferente => sem link; destino existente intacto; `readlink` correto.

### T7 - UI: escolher branches ao vincular
Regras: C3, C7. Arquivos: `workspaces/components/MainBranchesModal.tsx` (criar), `useWorkspacesController.ts`, `ProjectPillList.tsx`.
Depois de vincular, se o repositório tem branches, abre o modal: lista TODAS (marcando `remota`), múltipla escolha com checkbox, botão "Salvar" e "Pular" (= nenhuma, fluxo antigo). Item "Branches principais" no pill do projeto reabre o modal. Branch salva que sumiu aparece riscada e desmarcada.

### T8 - UI: nova aba pergunta a branch
Regras: C3, C7. Arquivos: `useTaskTabsController.ts`, `RoundedTmuxTabBar.tsx` (botão "+"), novo `NewTabBranchMenu.tsx`.
`openNewTab(baseBranch?)`. Com `project.mainBranches.length > 0` e já existindo aba raiz, o "+" abre um menu mínimo com as branches; sem configuração, abre direto como hoje. Erro de branch removida aparece no banner existente.

### T9 - Testes e documentação
`Project.spec.ts`, `ListProjectBranchesUseCase.spec.ts`, `GitCliBranchAdapter.spec.ts`, `GitCliWorktreeAdapter.spec.ts` (baseBranch + linker), e2e novo em `tests/e2e/main-branches.e2e.spec.ts` (vincula repo com 2 branches, seleciona uma, cria aba e confere o conteúdo da worktree).

## Rastreio
1 listar todas as branches: T2, T3, T7 | 2 múltipla escolha + salvar por projeto: T1, T2, T7 | 3 nova aba mostra as escolhidas: T8 | 4 worktree da branch escolhida: T5 | 5 symlinks seguros: T6 | 6 compatibilidade sem config: T1, T5, T8 | 7 cenários (branch removida, só remota, sem branches, worktree existente): T2, T3, T5, T7 | 8 Windows: T6 (junction).

## Decisões que preciso de você
1. A 1ª aba de um projeto continua sendo a pasta do projeto (sem pergunta). Ok?
2. Se o lockfile da branch escolhida for diferente, a nova worktree fica SEM `node_modules` (precisa instalar) em vez de compartilhar. Ok, ou prefere compartilhar mesmo assim com aviso?
3. Branch remota-only: criar a partir de `origin/<branch>` direto, sem criar branch local com o mesmo nome. Ok?
