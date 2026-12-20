# PLANO: vários repositórios na pasta vinculada (Fase 0 + Fase 1)

Investigação completa e decisões: `/tmp/claude-1000/s/291119112303/scratchpad/investigacao-multi-repo.md` (vira `docs/varios-repositorios.md` na T8).

## 1. Pedido

Problema: uma pasta vinculada como `flake/` tem vários repositórios Git filhos, cada um com seu remoto, e hoje o Bento não enxerga nenhum (a pasta mãe não é repositório).
Resultado desta etapa: (Fase 0) base segura no adaptador de worktree; (Fase 1) o Bento descobre os repositórios filhos e mostra no modal de branches da pasta, com a branch atual de cada um.
Afetado: quem vincula pasta mãe com vários repositórios. Quem vincula pasta que já é repositório (`boss2.0/`) não pode notar diferença.

Fora do escopo desta etapa: escolher branches por repositório e chave "Pode criar worktree" (Fase 2); criar ambiente com várias worktrees em `worktrees/` (Fase 3); Revisão/memória por repositório (Fase 4); submódulo e repositório aninhado (decidido: fora).

Decisões registradas:
- D1. A pasta vinculada já é repositório (ou está dentro de um): modo atual, sem varredura. Só varre quando o Git não responde da pasta, que é exatamente onde hoje nada de Git funciona. Por isso a Fase 1 não muda nenhum caminho do modo atual.
- D2. Descoberta não é salva; é lida do disco ao abrir o modal. Sem cache nesta fase (o modal abre raramente).
- D3. Na tela, nada de selo na linha da pasta (system design: sem badges). Os repositórios aparecem dentro do modal "Branches principais", no lugar da lista de branches vazia.

## 2. Pesquisa

Fluxo atual:
- Linha da pasta → botão de branch (`ProjectPillList.tsx:47-60`) → `MainBranchesModal` → `useMainBranchesController` chama `listProjectBranches` (`useMainBranchesController.ts:55`).
- Lista vazia (pasta sem Git, como `flake/`) → `onClose()` na hora (`useMainBranchesController.ts:62-66`): o botão parece não fazer nada.
- IPC: `WorkspaceIpcController.ts:110-113` → `ListProjectBranchesUseCase` → `GitCliBranchAdapter.listBranches` (`git -C <pasta> for-each-ref`, erro → `[]`).
- Montagem: `buildWorkspaces.ts:31` cria o adaptador dentro do bootstrap (R31).

Equivalentes a imitar:
- Use case: `ListProjectBranchesUseCase.ts` (acha workspace e projeto, chama porta, `Result`).
- Adaptador git: `GitCliBranchAdapter.ts` (`execFile` com `-C`, erro vira valor vazio) e teste `GitCliBranchAdapter.spec.ts` (repositórios reais em `os.tmpdir()`).
- Componente e teste: `ChatActivityFeed.spec.tsx` (`renderToStaticMarkup`).

Restrições achadas no código:
- `GitCliWorktreeAdapter.ts` tem 244 linhas úteis e está na lista `tests/fitness/baselines/large-files.json:4`: não pode crescer (R27). A Fase 3 vai mexer nele, então divide agora.
- `MainBranchesModal` tem 118 de 120 linhas úteis por componente (FF-16): extrair a lista de branches antes de acrescentar.
- `useMainBranchesController` já está na baseline de tamanho (`size-limits.json:15`): não pode crescer; esta mudança diminui ele.
- Lacuna atual: `provision` não desfaz a worktree se algo falhar depois do `worktree add` (`GitCliWorktreeAdapter.ts:73-96`).
- Caso real: `~/Documentos/projetos/fpf/POC-ETECH-ESCOLA-FLAKE/flake/` (5 repositórios, 16 worktrees `wt-*` com `.git` arquivo apontando para backend/frontend, 10 pastas sem Git).

Efeitos colaterais: o modal deixa de fechar sozinho só quando há repositórios filhos. Fechar no X (`CloseTaskTabUseCase`) e `remove()` do adaptador não são tocados.

## 3. Causa

n/a (feature). A lacuna de rollback da T2 é confirmada por leitura: nada entre `worktree add` (linha 73) e o `return` (linha 96) está em `try`.

## 4. Regras que se aplicam

- C1 core-domain puro, sem fs/child_process (constitution R1).
- C2 feature importa outra só pelo `index.ts` (R4).
- C3 IPC chama use case, recebe `unknown` e valida com zod (R5, R13).
- C4 arquivo ≤ 250 linhas; função ≤ 60 (componente ≤ 120), ≤ 4 parâmetros, ≤ 3 níveis; arquivo > 220 não cresce (R8, R27).
- C5 sem `any`, sem console (R9, R10).
- C6 adaptador e use case com teste; processo externo com integração real sem janela (R11, R34).
- C7 sem bloco de 8 linhas copiado (R28).
- C8 sem arquivo órfão nem export sem uso (R30).
- C9 infraestrutura só criada no bootstrap (R31).
- C10 nomes: `*UseCase.ts`, `*Adapter.ts`, hook em `hooks/` (R33).
- C11 worktree sujo nunca destruído sem `force` (R20): a T2 só remove a worktree recém-criada pela própria chamada.
- C12 visual do `docs/system-design.md`: texto 11px, mono só em caminho e branch, sem badge, paleta fechada (R21, R29).
- C13 textos em português, primeira maiúscula (R22).
- C14 não abrir janela sem o ok dela; não commitar sem pedido (R23, R24).

## 5. Estratégias

A. (escolhida) Porta nova `RepositoryDiscoveryGateway` + `ListProjectRepositoriesUseCase` no domínio de workspaces, adaptador `FsRepositoryDiscoveryAdapter`, novo canal IPC, lista só de leitura no modal existente.
B. Descobrir no "Vincular pasta" e salvar no `Project`: exige mudar o schema e desvincular para atualizar. Rejeitada.
C. Fazer `GitBranchGateway.listBranches` varrer subpastas: mistura responsabilidades e mexe num contrato que o fluxo de worktree usa. Rejeitada.

Por que A: não toca nenhum caminho do modo atual (D1), reaproveita o padrão de use case e adaptador, é a base que a Fase 2 usa para escolher branches por repositório.
Reversão: as tarefas são independentes; tirar o canal e voltar o `onClose` no controller restaura o comportamento antigo. T1 e T2 se revertem sozinhas.

## 6. Tarefas

### T1 - Dividir o GitCliWorktreeAdapter sem mudar comportamento
Objetivo: tirar as consultas ao Git para um módulo e deixar o adaptador abaixo de 220 linhas.
Regras: C4, C6, C8
Arquivos: `desktop-shell/src/main/features/task-tabs/infrastructure/gitRepoQueries.ts` (criar), `GitCliWorktreeAdapter.ts` (editar), `tests/fitness/baselines/large-files.json` (editar)
Depende de: nenhuma

Subtarefas
- [x] T1.1 Criar `gitRepoQueries.ts` com as funções que hoje são métodos privados (mesmo código, `gitBinary` vira parâmetro):

```ts
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Consultas ao Git usadas pelo adaptador de worktree (sem efeito no repositório). */
export async function runGit(gitBinary: string, cwd: string, args: ReadonlyArray<string>): Promise<string> {
  const { stdout } = await execFileAsync(gitBinary, ['-C', cwd, ...args], { encoding: 'utf-8' });
  return stdout;
}

async function refExists(gitBinary: string, repoDir: string, ref: string): Promise<boolean> {
  try {
    await runGit(gitBinary, repoDir, ['show-ref', '--verify', '--quiet', ref]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Local primeiro, depois remota (`origin/<branch>`). Nunca cai silenciosamente em outra branch:
 * se a base foi removida, o usuário precisa saber.
 */
export async function resolveStartPoint(gitBinary: string, repoDir: string, branch: string): Promise<string> {
  if (await refExists(gitBinary, repoDir, `refs/heads/${branch}`)) {
    return branch;
  }
  const remotes = (await runGit(gitBinary, repoDir, ['remote'])).split('\n').map((r) => r.trim());
  for (const remote of remotes.filter((name) => name.length > 0)) {
    if (await refExists(gitBinary, repoDir, `refs/remotes/${remote}/${branch}`)) {
      return `${remote}/${branch}`;
    }
  }
  throw new Error(
    `A branch base "${branch}" não existe mais. Reconfigure as branches principais do projeto.`
  );
}

/** Branch atual do projeto (origem quando nenhuma base foi escolhida); null em HEAD destacado. */
export async function currentBranchName(gitBinary: string, repoDir: string): Promise<string | null> {
  try {
    const name = (await runGit(gitBinary, repoDir, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
    return name.length > 0 && name !== 'HEAD' ? name : null;
  } catch {
    return null;
  }
}

/** Prefere o checkout que está na branch base (suas dependências batem com ela); senão a raiz. */
export async function resolveDependencySource(
  gitBinary: string,
  repoDir: string,
  baseBranch: string | undefined
): Promise<string> {
  if (!baseBranch) {
    return repoDir;
  }
  try {
    const listing = await runGit(gitBinary, repoDir, ['worktree', 'list', '--porcelain']);
    for (const block of listing.split('\n\n')) {
      const lines = block.split('\n');
      const worktreeLine = lines.find((line) => line.startsWith('worktree '));
      const onBase = lines.some((line) => line === `branch refs/heads/${baseBranch}`);
      if (worktreeLine && onBase) {
        return worktreeLine.slice('worktree '.length);
      }
    }
  } catch {
    return repoDir;
  }
  return repoDir;
}

export async function hasValidGitHead(gitBinary: string, directory: string): Promise<boolean> {
  try {
    await runGit(gitBinary, directory, ['rev-parse', '--verify', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

export async function resolveCommonGitDir(gitBinary: string, directory: string): Promise<string | null> {
  try {
    const trimmed = (await runGit(gitBinary, directory, ['rev-parse', '--git-common-dir'])).trim();
    return trimmed.length === 0 ? null : path.resolve(directory, trimmed);
  } catch {
    return null;
  }
}
```

- [x] T1.2 No `GitCliWorktreeAdapter.ts`: apagar os métodos privados `resolveStartPoint`, `currentBranchName`, `refExists`, `resolveDependencySource`, `hasValidGitHead`, `resolveCommonGitDir`, `runGit`, o `execFileAsync` e os imports `execFile`/`promisify`; importar do módulo novo; trocar as chamadas:
  - `this.hasValidGitHead(x)` → `hasValidGitHead(this.gitBinary, x)`
  - `this.resolveStartPoint(a, b)` → `resolveStartPoint(this.gitBinary, a, b)`
  - `this.resolveDependencySource(a, b)` → `resolveDependencySource(this.gitBinary, a, b)`
  - `this.currentBranchName(x)` → `currentBranchName(this.gitBinary, x)`
  - `this.resolveCommonGitDir(x)` → `resolveCommonGitDir(this.gitBinary, x)`
  - `this.runGit(cwd, args)` → `runGit(this.gitBinary, cwd, args)`

```ts
import {
  currentBranchName,
  hasValidGitHead,
  resolveCommonGitDir,
  resolveDependencySource,
  resolveStartPoint,
  runGit
} from './gitRepoQueries';
```

- [x] T1.3 Tirar a linha `GitCliWorktreeAdapter.ts 244` de `tests/fitness/baselines/large-files.json` (o ratchet falha se a exceção corrigida continuar na lista).

Critérios de aceite
- [ ] `GitCliWorktreeAdapter.spec.ts` passa sem nenhuma alteração no teste.
- [ ] Adaptador com ≤ 220 linhas úteis; FF-16 verde sem a linha na baseline.
- [ ] Nenhuma mudança de comportamento (mesmos comandos git, mesma ordem).

Verificação da tarefa: `yarn vitest run packages/desktop-shell/src/main/features/task-tabs/infrastructure/GitCliWorktreeAdapter.spec.ts && yarn check:all`

### T2 - Desfazer a worktree quando uma etapa depois do `worktree add` falha
Objetivo: não deixar worktree e branch `bento/...` órfãs (lacuna atual; vira falha parcial frequente na Fase 3).
Regras: C6, C11
Arquivos: `GitCliWorktreeAdapter.ts` (editar), `GitCliWorktreeAdapter.spec.ts` (editar)
Depende de: T1

Subtarefas
- [x] T2.1 Teste primeiro (acrescentar ao spec):

```ts
describe('GitCliWorktreeAdapter (falha depois de criar a worktree)', () => {
  it.skipIf(process.getuid?.() === 0)('desfaz worktree e branch e repassa o erro', async () => {
    const { repo, adapter, root } = await buildFixture(false);
    const unreadable = path.join(repo, '.env.local');
    await fs.writeFile(unreadable, 'SEGREDO=1');
    await fs.chmod(unreadable, 0o000);
    const req = request(repo);

    await expect(adapter.provision(req)).rejects.toThrow();

    await fs.chmod(unreadable, 0o600);
    await expect(fs.lstat(path.join(root, 'wts', 'p', req.tabSlug))).rejects.toThrow();
    const branches = await run('/usr/bin/git', ['-C', repo, 'branch', '--list', `bento/${req.tabSlug}`]);
    expect(branches.stdout.trim()).toBe('');
  });
});
```

- [x] T2.2 No `provision`, envolver o que vem depois do `worktree add` e desfazer na falha. O trecho entre `await this.copyEnvFiles(...)` e o `return` vira um método `prepareWorktree(request, targetDir, branchName)` que devolve o `ProvisionWorktreeResult`:

```ts
    await runGit(this.gitBinary, request.projectRootPath, [
      'worktree', 'add', '-b', branchName, targetDir, startPoint
    ]);
    try {
      return await this.prepareWorktree(request, targetDir, branchName);
    } catch (error) {
      await this.discardFreshWorktree(request.projectRootPath, targetDir, branchName);
      throw error;
    }
  }

  /** Worktree criada nesta mesma chamada e que não ficou pronta: nada do usuário está nela. */
  private async discardFreshWorktree(repoDir: string, targetDir: string, branchName: string): Promise<void> {
    try {
      await runGit(this.gitBinary, repoDir, ['worktree', 'remove', '--force', targetDir]);
    } catch {
      await fs.rm(targetDir, { recursive: true, force: true });
      await runGit(this.gitBinary, repoDir, ['worktree', 'prune']).catch(() => '');
    }
    await this.deleteBranchQuietly(repoDir, branchName);
  }

  private async prepareWorktree(
    request: ProvisionWorktreeRequest,
    targetDir: string,
    branchName: string
  ): Promise<ProvisionWorktreeResult> {
    await this.copyEnvFiles(request.projectRootPath, targetDir);
    const dependencySource = await resolveDependencySource(
      this.gitBinary,
      request.projectRootPath,
      request.baseBranch
    );
    const report = await linkSharedDependencies(dependencySource, targetDir);
    const shared = await linkProjectSharedPaths(
      request.projectRootPath,
      targetDir,
      [...AUTOMATIC_CLAUDE_PATHS, ...(request.sharedPaths ?? [])]
    );
    const toExclude = [...report.linked, ...shared.linked.map((item) => `/${item}`)];
    if (toExclude.length > 0) {
      await this.excludeLocalEntries(targetDir, toExclude);
    }
    const baseBranch =
      request.baseBranch ?? (await currentBranchName(this.gitBinary, request.projectRootPath));
    return { workspaceDirectory: targetDir, branchName, baseBranch };
  }
```

Critérios de aceite
- [x] Teste novo passa: pasta da worktree e branch `bento/...` não existem depois da falha; o erro original chega a quem chamou.
- [x] Testes antigos do adaptador passam sem alteração (caminho de sucesso igual).
- [ ] `remove()`, `CloseTaskTabUseCase` e FF-06 sem alteração (fechar no X intacto).
- [ ] Adaptador continua ≤ 220 linhas úteis.

Verificação da tarefa: `yarn vitest run packages/desktop-shell/src/main/features/task-tabs/infrastructure/GitCliWorktreeAdapter.spec.ts tests/fitness/worktree-safety.fitness.spec.ts`

### T3 - Porta e use case de descoberta no domínio
Objetivo: contrato puro de "quais repositórios há nesta pasta vinculada".
Regras: C1, C6, C10
Arquivos: `core-domain/src/features/workspaces/domain/RepositoryDiscoveryGateway.ts` (criar), `application/ListProjectRepositoriesUseCase.ts` (criar), `application/ProjectRepositories.spec.ts` (criar), `workspaces/index.ts` (editar)
Depende de: nenhuma

Subtarefas
- [x] T3.1 `domain/RepositoryDiscoveryGateway.ts`:

```ts
export interface DiscoveredRepository {
  /** Caminho relativo à pasta vinculada, com `/`; `.` quando a própria pasta é o repositório. */
  readonly relativePath: string;
  readonly name: string;
  /** null em HEAD destacado ou repositório sem commits. */
  readonly currentBranch: string | null;
}

export interface RepositoryDiscovery {
  /** A pasta vinculada já é (ou está dentro de) um repositório: vale o modo de sempre. */
  readonly insideRepository: boolean;
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  /** A busca parou no limite de pastas: pode haver repositório não listado. */
  readonly truncated: boolean;
}

export interface RepositoryDiscoveryGateway {
  /** Lê do disco a cada chamada; nada é salvo. */
  discover(linkedFolderPath: string): Promise<RepositoryDiscovery>;
}
```

- [x] T3.2 `application/ListProjectRepositoriesUseCase.ts`:

```ts
import { err, ok, type Result } from '../../../shared';
import {
  type RepositoryDiscovery,
  type RepositoryDiscoveryGateway
} from '../domain/RepositoryDiscoveryGateway';
import { ProjectNotFoundError, WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';

export interface ListProjectRepositoriesInput {
  readonly workspaceId: string;
  readonly projectId: string;
}

export type ListProjectRepositoriesError = WorkspaceNotFoundError | ProjectNotFoundError;

/** Repositórios Git dentro da pasta vinculada (ex.: backend e frontend numa pasta mãe). */
export class ListProjectRepositoriesUseCase {
  public constructor(
    private readonly repository: WorkspaceRepository,
    private readonly discovery: RepositoryDiscoveryGateway
  ) {}

  public async execute(
    input: ListProjectRepositoriesInput
  ): Promise<Result<RepositoryDiscovery, ListProjectRepositoriesError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }
    const project = workspace.projects.find((item) => item.id === input.projectId);
    if (!project) {
      return err(new ProjectNotFoundError(input.projectId));
    }
    return ok(await this.discovery.discover(project.path.value));
  }
}
```

- [x] T3.3 `application/ProjectRepositories.spec.ts` (fixture igual ao `ProjectBranches.spec.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { Project } from '../domain/Project';
import { ProjectPath } from '../domain/ProjectPath';
import { type RepositoryDiscoveryGateway } from '../domain/RepositoryDiscoveryGateway';
import { Workspace } from '../domain/Workspace';
import { WorkspaceName } from '../domain/WorkspaceName';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { ListProjectRepositoriesUseCase } from './ListProjectRepositoriesUseCase';

function buildRepo(): WorkspaceRepository {
  const folder = ProjectPath.create('/tmp/flake');
  const name = WorkspaceName.create('Flake');
  if (!folder.ok || !name.ok) {
    throw new Error('fixture inválida');
  }
  const workspace = Workspace.create({
    id: 'w1',
    name: name.value,
    projects: [Project.create({ id: 'p1', path: folder.value })]
  });
  return {
    findAll: async () => [workspace],
    findById: async (id) => (id === 'w1' ? workspace : null),
    save: async () => undefined,
    delete: async () => undefined
  };
}

describe('Repositórios da pasta vinculada', () => {
  it('pergunta à descoberta pelo caminho da pasta vinculada', async () => {
    const asked: string[] = [];
    const discovery: RepositoryDiscoveryGateway = {
      discover: async (folder) => {
        asked.push(folder);
        return {
          insideRepository: false,
          truncated: false,
          repositories: [{ relativePath: 'backend', name: 'backend', currentBranch: 'develop' }]
        };
      }
    };
    const result = await new ListProjectRepositoriesUseCase(buildRepo(), discovery).execute({
      workspaceId: 'w1',
      projectId: 'p1'
    });
    expect(asked).toEqual(['/tmp/flake']);
    expect(result.ok && result.value.repositories.map((item) => item.relativePath)).toEqual(['backend']);
  });

  it('workspace ou pasta inexistente vira erro, sem consultar o disco', async () => {
    let calls = 0;
    const discovery: RepositoryDiscoveryGateway = {
      discover: async () => {
        calls += 1;
        return { insideRepository: false, truncated: false, repositories: [] };
      }
    };
    const useCase = new ListProjectRepositoriesUseCase(buildRepo(), discovery);
    const noWorkspace = await useCase.execute({ workspaceId: 'x', projectId: 'p1' });
    const noProject = await useCase.execute({ workspaceId: 'w1', projectId: 'x' });
    expect(noWorkspace.ok ? null : noWorkspace.error.code).toBe('WORKSPACE_NOT_FOUND');
    expect(noProject.ok ? null : noProject.error.code).toBe('PROJECT_NOT_FOUND');
    expect(calls).toBe(0);
  });
});
```
(Conferir na execução os códigos reais em `WorkspaceErrors.ts`.)

- [x] T3.4 Exportar no `core-domain/src/features/workspaces/index.ts`:

```ts
export type {
  DiscoveredRepository,
  RepositoryDiscovery,
  RepositoryDiscoveryGateway
} from './domain/RepositoryDiscoveryGateway';
export {
  ListProjectRepositoriesUseCase,
  type ListProjectRepositoriesInput,
  type ListProjectRepositoriesError
} from './application/ListProjectRepositoriesUseCase';
```

Critérios de aceite
- [ ] Spec novo passa; nada importa `fs`/`child_process` no core-domain (FF-01).
- [ ] Erros: workspace e pasta inexistentes devolvem erro sem chamar a descoberta.

Verificação da tarefa: `yarn vitest run packages/core-domain/src/features/workspaces && yarn typecheck`

### T4 - Adaptador de descoberta com Git real
Objetivo: achar os repositórios filhos em qualquer profundidade, sem entrar em repositório já achado nem em pasta gerada.
Regras: C4, C5, C6, C10
Arquivos: `desktop-shell/src/main/features/workspaces/infrastructure/FsRepositoryDiscoveryAdapter.ts` (criar), `FsRepositoryDiscoveryAdapter.spec.ts` (criar), `workspaces/index.ts` (editar)
Depende de: T3

Subtarefas
- [x] T4.1 Teste primeiro, `FsRepositoryDiscoveryAdapter.spec.ts` (montagem parecida com o `flake/`):

```ts
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { FsRepositoryDiscoveryAdapter } from './FsRepositoryDiscoveryAdapter';

const run = promisify(execFile);
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function git(cwd: string, ...args: string[]): Promise<void> {
  await run('/usr/bin/git', ['-C', cwd, '-c', 'user.email=t@t.t', '-c', 'user.name=t', ...args]);
}

async function makeRepo(dir: string, branch: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  await git(dir, 'init', '-b', branch);
  await fs.writeFile(path.join(dir, 'a.txt'), '1');
  await git(dir, 'add', '.');
  await git(dir, 'commit', '-m', 'init');
}

async function tempRoot(): Promise<string> {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'bento-disc-')));
  tempDirs.push(root);
  return root;
}

describe('FsRepositoryDiscoveryAdapter', () => {
  it('pasta mãe: acha filhos em qualquer nível e ignora worktree, pasta gerada e repositório interno', async () => {
    const root = await tempRoot();
    await makeRepo(path.join(root, 'backend'), 'develop');
    await makeRepo(path.join(root, 'frontend'), 'main');
    await makeRepo(path.join(root, 'projetos', 'mobile'), 'main');
    await makeRepo(path.join(root, 'backend', 'libs', 'interno'), 'main');
    await makeRepo(path.join(root, 'node_modules', 'pacote'), 'main');
    await fs.mkdir(path.join(root, 'docs'));
    await git(path.join(root, 'frontend'), 'worktree', 'add', '-b', 'tarefa', path.join(root, 'wt-tarefa-fe'));

    const result = await new FsRepositoryDiscoveryAdapter().discover(root);

    expect(result.insideRepository).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.repositories).toEqual([
      { relativePath: 'backend', name: 'backend', currentBranch: 'develop' },
      { relativePath: 'frontend', name: 'frontend', currentBranch: 'main' },
      { relativePath: 'projetos/mobile', name: 'mobile', currentBranch: 'main' }
    ]);
  });

  it('pasta que já é repositório: modo de sempre, sem varrer', async () => {
    const root = await tempRoot();
    await makeRepo(root, 'main');
    await makeRepo(path.join(root, 'filho'), 'main');

    const result = await new FsRepositoryDiscoveryAdapter().discover(root);

    expect(result.insideRepository).toBe(true);
    expect(result.repositories).toEqual([
      { relativePath: '.', name: path.basename(root), currentBranch: 'main' }
    ]);
  });

  it('worktree cujo repositório principal está fora da pasta entra como repositório', async () => {
    const outside = await tempRoot();
    const root = await tempRoot();
    await makeRepo(path.join(outside, 'api'), 'main');
    await git(path.join(outside, 'api'), 'worktree', 'add', '-b', 'x', path.join(root, 'api-x'));

    const result = await new FsRepositoryDiscoveryAdapter().discover(root);

    expect(result.repositories).toEqual([{ relativePath: 'api-x', name: 'api-x', currentBranch: 'x' }]);
  });

  it('não segue link simbólico e pasta inexistente ou sem Git devolve vazio', async () => {
    const outside = await tempRoot();
    const root = await tempRoot();
    await makeRepo(path.join(outside, 'api'), 'main');
    await fs.symlink(path.join(outside, 'api'), path.join(root, 'link-api'));
    const adapter = new FsRepositoryDiscoveryAdapter();

    expect((await adapter.discover(root)).repositories).toEqual([]);
    expect(await adapter.discover(path.join(root, 'nao-existe'))).toEqual({
      insideRepository: false,
      repositories: [],
      truncated: false
    });
  });
});
```

- [x] T4.2 `FsRepositoryDiscoveryAdapter.ts`:

```ts
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  type DiscoveredRepository,
  type RepositoryDiscovery,
  type RepositoryDiscoveryGateway
} from '@bento/core-domain';

const execFileAsync = promisify(execFile);

/** Dependências e saídas de build: nunca guardam repositório do usuário e costumam ser enormes. */
const SKIPPED_DIRS = new Set([
  'node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', '__pycache__', 'venv'
]);
const MAX_DEPTH = 6;
const MAX_VISITED_DIRS = 5000;
const EMPTY: RepositoryDiscovery = { insideRepository: false, repositories: [], truncated: false };

interface ScanResult {
  readonly candidates: ReadonlyArray<string>;
  readonly truncated: boolean;
}

interface DirListing {
  readonly hasDotGit: boolean;
  readonly children: ReadonlyArray<string>;
}

/** Subpastas reais (link simbólico não conta), sem ocultas e sem as geradas. */
async function listDir(dir: string): Promise<DirListing> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const children = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED_DIRS.has(entry.name))
    .map((entry) => path.join(dir, entry.name));
  return { hasDotGit: entries.some((entry) => entry.name === '.git'), children };
}

function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative.length > 0 && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/**
 * Pasta vinculada que tem vários repositórios filhos (cada um com seu remoto). Se a própria pasta
 * já responde ao Git, é o modo de sempre e nada é varrido.
 */
export class FsRepositoryDiscoveryAdapter implements RepositoryDiscoveryGateway {
  public constructor(private readonly gitBinary: string = '/usr/bin/git') {}

  public async discover(linkedFolderPath: string): Promise<RepositoryDiscovery> {
    const root = await fs.realpath(linkedFolderPath).catch(() => null);
    if (!root) {
      return EMPTY;
    }
    if ((await this.git(root, ['rev-parse', '--show-toplevel'])) !== null) {
      return { insideRepository: true, repositories: [await this.describe(root, root)], truncated: false };
    }
    const scan = await this.scan(root);
    const repositories: DiscoveredRepository[] = [];
    for (const dir of scan.candidates) {
      if (await this.isIndependentRepository(root, dir)) {
        repositories.push(await this.describe(root, dir));
      }
    }
    repositories.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    return { insideRepository: false, repositories, truncated: scan.truncated };
  }

  /** Busca em largura; para de descer ao achar `.git` (não entra em repositório já achado). */
  private async scan(root: string): Promise<ScanResult> {
    const candidates: string[] = [];
    let level: ReadonlyArray<string> = [root];
    let visited = 0;
    for (let depth = 0; depth <= MAX_DEPTH && level.length > 0; depth += 1) {
      const next: string[] = [];
      for (const dir of level) {
        visited += 1;
        if (visited > MAX_VISITED_DIRS) {
          return { candidates, truncated: true };
        }
        const listing = await listDir(dir);
        if (listing.hasDotGit && dir !== root) {
          candidates.push(dir);
        } else {
          next.push(...listing.children);
        }
      }
      level = next;
    }
    return { candidates, truncated: false };
  }

  /**
   * O Git confirma que a pasta é raiz de checkout (descarta `.git` quebrado) e, se for worktree de
   * um repositório que já está na pasta (ex.: `wt-*` do frontend), não conta como repositório novo.
   */
  private async isIndependentRepository(root: string, dir: string): Promise<boolean> {
    if ((await this.git(dir, ['rev-parse', '--show-toplevel'])) !== dir) {
      return false;
    }
    const commonDir = await this.git(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    const mainCheckout = commonDir && path.basename(commonDir) === '.git' ? path.dirname(commonDir) : dir;
    return mainCheckout === dir || !isInside(root, mainCheckout);
  }

  private async describe(root: string, dir: string): Promise<DiscoveredRepository> {
    const relative = path.relative(root, dir).split(path.sep).join('/');
    const branch = await this.git(dir, ['branch', '--show-current']);
    return {
      relativePath: relative.length > 0 ? relative : '.',
      name: path.basename(dir),
      currentBranch: branch && branch.length > 0 ? branch : null
    };
  }

  /** Saída sem espaços nas pontas; null quando o Git falha. */
  private async git(cwd: string, args: ReadonlyArray<string>): Promise<string | null> {
    try {
      const { stdout } = await execFileAsync(this.gitBinary, ['-C', cwd, ...args], { encoding: 'utf-8' });
      return stdout.trim();
    } catch {
      return null;
    }
  }
}
```

- [x] T4.3 Exportar em `desktop-shell/src/main/features/workspaces/index.ts`:

```ts
export { FsRepositoryDiscoveryAdapter } from './infrastructure/FsRepositoryDiscoveryAdapter';
```

Critérios de aceite
- [ ] Os 4 testes passam (filhos em vários níveis; `wt-*` do frontend fora; `node_modules` e repositório interno fora; pasta que é repositório sem varrer; worktree de repositório externo entra; link simbólico não seguido; pasta inexistente vazia).
- [ ] Rodado à mão contra o `flake/` real (só leitura): 5 repositórios, nenhuma `wt-*`.

Verificação da tarefa: `yarn vitest run packages/desktop-shell/src/main/features/workspaces/infrastructure/FsRepositoryDiscoveryAdapter.spec.ts`

### T5 - Canal IPC, ponte e montagem
Objetivo: o renderer consegue pedir a lista de repositórios.
Regras: C3, C9, C8
Arquivos: `shared/contracts/workspaces-ipc.ts`, `preload/index.ts`, `main/features/workspaces/ipc/WorkspaceIpcController.ts`, `main/bootstrap/buildWorkspaces.ts` (editar todos)
Depende de: T3, T4

Subtarefas
- [x] T5.1 Contrato (`workspaces-ipc.ts`): no `WORKSPACE_IPC_CHANNELS` acrescentar `LIST_PROJECT_REPOSITORIES: 'bento:workspaces:list-project-repositories',`; no import de tipos trocar para `type ProjectBranchesDto, type RepositoryDiscovery, type WorkspaceDto`; na `WorkspacesBridgeApi`:

```ts
  /** Repositórios Git dentro da pasta vinculada (pasta mãe com vários repositórios). */
  listProjectRepositories(
    workspaceId: string,
    projectId: string
  ): Promise<IpcResponse<RepositoryDiscovery>>;
```

- [x] T5.2 Preload (`preload/index.ts`), depois de `listProjectBranches`:

```ts
    listProjectRepositories: (workspaceId: string, projectId: string) =>
      ipcRenderer.invoke(WORKSPACE_IPC_CHANNELS.LIST_PROJECT_REPOSITORIES, { workspaceId, projectId }),
```

- [x] T5.3 Controller: importar `type ListProjectRepositoriesUseCase`; em `WorkspaceIpcControllerDeps` acrescentar `readonly listProjectRepositories: ListProjectRepositoriesUseCase;`; em `registerProjectHandlers`, depois do handler de branches:

```ts
    this.registerHandler(WORKSPACE_IPC_CHANNELS.LIST_PROJECT_REPOSITORIES, async (payload) => {
      const parsed = removeProjectSchema.parse(payload);
      return fromDomainResult(await this.deps.listProjectRepositories.execute(parsed));
    });
```

- [x] T5.4 Bootstrap (`buildWorkspaces.ts`): importar `ListProjectRepositoriesUseCase` do core-domain e `FsRepositoryDiscoveryAdapter` de `../features/workspaces`; acrescentar:

```ts
    listProjectRepositories: new ListProjectRepositoriesUseCase(
      workspaceRepo,
      new FsRepositoryDiscoveryAdapter()
    ),
```

Critérios de aceite
- [ ] `yarn typecheck` verde (preload cumpre a `WorkspacesBridgeApi`).
- [ ] Payload validado com zod antes do uso (FF-07 verde).

Verificação da tarefa: `yarn typecheck && yarn vitest run tests/fitness`

### T6 - Tirar a lista de branches do modal para um componente
Objetivo: abrir espaço no `MainBranchesModal` (118/120 linhas) sem mudar a tela.
Regras: C4, C7, C12
Arquivos: `renderer/features/workspaces/components/BranchChecklist.tsx` (criar), `MainBranchesModal.tsx` (editar)
Depende de: nenhuma

Subtarefas
- [x] T6.1 Criar `BranchChecklist.tsx` movendo (não copiando) do modal: o estado `query`, o `useMemo` de `visible`, o `<div>` da busca e a `<ul>` da lista, sem mudar classes nem `data-testid`:

```tsx
import { useMemo, useState } from 'react';
import { type BranchInfo } from '@bento/core-domain';
import { scoreText } from '../../../../shared/search/fuzzyScore';

export interface BranchChecklistProps {
  readonly branches: ReadonlyArray<BranchInfo>;
  readonly checked: ReadonlyArray<string>;
  readonly onToggle: (name: string) => void;
}

/** Busca e lista de branches com caixa de seleção (branches principais de um repositório). */
export function BranchChecklist({ branches, checked, onToggle }: BranchChecklistProps) {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const term = query.trim();
    if (term.length === 0) {
      return branches;
    }
    return branches
      .map((branch) => ({ branch, score: scoreText(term, branch.name) }))
      .filter((item): item is { branch: BranchInfo; score: number } => item.score !== null)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.branch);
  }, [branches, query]);

  return (
    <>
      <div className="px-4 pb-1">
        {/* <input ...> movido do modal sem alteração */}
      </div>
      <ul className="max-h-72 overflow-y-auto px-2 py-1" data-testid="main-branches-list">
        {/* itens movidos do modal; `toggle(branch.name)` vira `onToggle(branch.name)` */}
      </ul>
    </>
  );
}
```
(Na execução o JSX entra inteiro, copiado de `MainBranchesModal.tsx:76-111`; os dois comentários acima marcam só onde.)

- [x] T6.2 No modal: apagar `query`, `visible`, os imports `useMemo`, `useState`, `scoreText`; no lugar da busca e da lista, `<BranchChecklist branches={data?.branches ?? []} checked={checked} onToggle={toggle} />`.

Critérios de aceite
- [ ] Mesmos `data-testid` (`main-branches-search`, `main-branches-list`, `main-branch-option-*`).
- [ ] `MainBranchesModal` cai para perto de 85 linhas úteis; FF-16 e FF-17 verdes.

Verificação da tarefa: `yarn typecheck && yarn vitest run tests/fitness/size-limits.fitness.spec.ts tests/fitness/dry.fitness.spec.ts`

### T7 - Mostrar os repositórios no modal da pasta
Objetivo: em pasta mãe, o botão de branch abre o modal com os repositórios e a branch atual de cada um (hoje fecha sem mostrar nada).
Regras: C3 (hook chama a ponte, componente não), C12, C13
Arquivos: `renderer/features/workspaces/hooks/useProjectRepositories.ts` (criar), `components/ProjectRepositoryList.tsx` (criar), `components/ProjectRepositoryList.spec.tsx` (criar), `hooks/useMainBranchesController.ts` (editar), `components/MainBranchesModal.tsx` (editar)
Depende de: T5, T6

Subtarefas
- [x] T7.1 `hooks/useProjectRepositories.ts`:

```ts
import { useEffect, useState } from 'react';
import { type DiscoveredRepository } from '@bento/core-domain';
import { type MainBranchesTarget } from './useMainBranchesController';

export interface ProjectRepositoriesState {
  readonly loaded: boolean;
  /** Só na pasta mãe; pasta que já é repositório fica vazia (modo de sempre). */
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  readonly truncated: boolean;
}

const LOADING: ProjectRepositoriesState = { loaded: false, repositories: [], truncated: false };

export function useProjectRepositories(target: MainBranchesTarget | null): ProjectRepositoriesState {
  const [state, setState] = useState<ProjectRepositoriesState>(LOADING);

  useEffect(() => {
    if (!target) {
      return undefined;
    }
    let cancelled = false;
    setState(LOADING);
    void window.bentoApi.workspaces
      .listProjectRepositories(target.workspaceId, target.project.id)
      .then((response) => {
        if (cancelled) {
          return;
        }
        const isParentFolder = response.ok && !response.data.insideRepository;
        setState({
          loaded: true,
          repositories: isParentFolder ? response.data.repositories : [],
          truncated: isParentFolder && response.data.truncated
        });
      });
    return () => {
      cancelled = true;
    };
  }, [target]);

  return state;
}
```

- [x] T7.2 `components/ProjectRepositoryList.tsx`:

```tsx
import { GitBranch } from 'lucide-react';
import { type DiscoveredRepository } from '@bento/core-domain';

export interface ProjectRepositoryListProps {
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  readonly truncated: boolean;
}

/** Repositórios achados dentro da pasta vinculada, cada um com a branch atual. */
export function ProjectRepositoryList({ repositories, truncated }: ProjectRepositoryListProps) {
  return (
    <div className="px-2 py-1">
      <ul className="max-h-72 overflow-y-auto" data-testid="project-repository-list">
        {repositories.map((repository) => (
          <li
            key={repository.relativePath}
            data-testid={`project-repository-${repository.relativePath}`}
            className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[11px]"
          >
            <span className="shrink-0 font-medium text-zinc-100">{repository.name}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-500">
              {repository.relativePath}
            </span>
            <span className="flex shrink-0 items-center gap-1 font-mono text-[10.5px] text-zinc-400">
              <GitBranch size={12} strokeWidth={1.6} className="text-zinc-500" />
              {repository.currentBranch ?? 'Sem branch'}
            </span>
          </li>
        ))}
      </ul>
      {truncated ? (
        <p className="px-3 pt-1 text-[11px] text-zinc-500">
          A busca parou no limite de pastas: pode haver repositório não listado.
        </p>
      ) : null}
    </div>
  );
}
```

- [x] T7.3 `components/ProjectRepositoryList.spec.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProjectRepositoryList } from './ProjectRepositoryList';

describe('ProjectRepositoryList', () => {
  it('mostra nome, caminho e branch atual; HEAD destacado vira "Sem branch"', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList
        truncated={false}
        repositories={[
          { relativePath: 'poc-sdd-backend', name: 'poc-sdd-backend', currentBranch: 'develop' },
          { relativePath: 'projetos/mobile', name: 'mobile', currentBranch: null }
        ]}
      />
    );
    expect(html).toContain('poc-sdd-backend');
    expect(html).toContain('develop');
    expect(html).toContain('projetos/mobile');
    expect(html).toContain('Sem branch');
    expect(html).not.toContain('limite de pastas');
  });

  it('avisa quando a busca parou no limite', () => {
    const html = renderToStaticMarkup(<ProjectRepositoryList truncated repositories={[]} />);
    expect(html).toContain('limite de pastas');
  });
});
```

- [x] T7.4 `useMainBranchesController.ts`: a decisão de fechar sai daqui e vai para o modal (o controller só encolhe). Trocar:

```ts
        // Pasta sem git (ou sem commits): nada para escolher, mantém o fluxo antigo.
        if (response.data.branches.length === 0) {
          onClose();
          return;
        }
        setData(response.data);
```
por
```ts
        // Sem branches, o modal decide: fecha (fluxo antigo) ou mostra os repositórios da pasta.
        setData(response.data);
```
e as dependências do efeito de `[target, onClose]` para `[target]`.

- [x] T7.5 `MainBranchesModal.tsx`: importar `useEffect`, `useProjectRepositories` e `ProjectRepositoryList`; logo depois do `useMainBranchesController(...)`:

```tsx
  const repos = useProjectRepositories(target);
  const nothingToChoose =
    data !== null && data.branches.length === 0 && repos.loaded && repos.repositories.length === 0;
  useEffect(() => {
    if (nothingToChoose) {
      onClose();
    }
  }, [nothingToChoose, onClose]);

  if (!target || (!data && !error) || !repos.loaded || nothingToChoose) {
    return null;
  }
  const repoCount = repos.repositories.length;
```
subtítulo:
```tsx
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {repoCount > 0
              ? `${target.project.name}: ${repoCount} ${repoCount === 1 ? 'repositório' : 'repositórios'} nesta pasta.`
              : `${target.project.name}: novas abas partem de uma destas branches.`}
          </p>
```
lista:
```tsx
        {repoCount > 0 ? (
          <ProjectRepositoryList repositories={repos.repositories} truncated={repos.truncated} />
        ) : (
          <BranchChecklist branches={data?.branches ?? []} checked={checked} onToggle={toggle} />
        )}
```

Critérios de aceite
- [ ] Pasta que é repositório (`boss2.0/`): modal igual ao de hoje (mesmo subtítulo, mesma lista, mesmos `data-testid`).
- [ ] Pasta sem Git e sem filhos: modal continua fechando sozinho, sem piscar (retorna `null` até decidir).
- [ ] Pasta mãe (`flake/`): modal abre com "flake: 5 repositórios nesta pasta." e a lista com a branch atual de cada um.
- [ ] Erro no IPC de repositórios: cai no fluxo antigo (lista vazia).
- [ ] Componente do modal ≤ 120 linhas úteis; `useMainBranchesController` não cresce.
- [ ] Conferir a tela de verdade só com o ok da Heloysa (R23).

Verificação da tarefa: `yarn vitest run packages/desktop-shell/src/renderer/features/workspaces && yarn check:all`

### T8 - Documento da feature
Objetivo: guardar investigação e decisões no repositório.
Regras: C13
Arquivos: `docs/varios-repositorios.md` (criar)
Depende de: T7

Subtarefas
- [x] T8.1 Copiar `/tmp/claude-1000/s/291119112303/scratchpad/investigacao-multi-repo.md` para `docs/varios-repositorios.md` e acrescentar no topo "Estado: Fases 0 e 1 feitas (descoberta e exibição); Fases 2 a 5 pendentes".

Critérios de aceite
- [ ] Documento no repositório, sem dado pessoal além de caminhos de exemplo.

Verificação da tarefa: `test -f docs/varios-repositorios.md`

## Rastreio (pedido → tarefas)

- Base segura do adaptador (limite de linhas) → T1
- Sem worktree órfã em falha → T2
- Descoberta automática em qualquer profundidade → T3, T4
- Sem duplicar `wt-*`, sem `node_modules`, sem repositório interno, sem seguir link → T4
- Mostrar nome, caminho e branch atual de cada repositório → T5, T6, T7
- Repositório único (`boss2.0/`) idêntico → D1, T4 (teste 2), T7 (aceite 1)
- Fechar no X intacto → T2 (aceite), nenhuma tarefa toca `CloseTaskTabUseCase`/`remove()`
- Registro das decisões → T8

## Execução

T1 a T8 feitas. Divergências do plano:
- T7: o lint acusou complexidade 17 no `MainBranchesModal`. A decisão de fechar foi para dentro do `useProjectRepositories` (recebe `branchesEmpty` e `onClose`, devolve `ready`), o subtítulo virou `subtitle()` e a escolha lista/branches virou o subcomponente `ModalChoices` no mesmo arquivo.
- T4: rodado contra o `flake/` real: 5 repositórios, nenhuma `wt-*`, 213 ms; `boss2.0` → `insideRepository: true`.

## Validação

- Passada 1: `yarn check:all` verde (291 testes + 37 fitness) e `yarn build` ok. Rodada completa com integração: 84 arquivos ok e 1 pulado que já existia (BrowserMcpFlow); numa das rodadas houve 1 falha que não se repetiu em duas rodadas seguidas. Nenhum Chromium de teste ficou aberto.
- Passada 2: requisitos com teste (adaptador 4, use case 2, componente 2, rollback 1) e rodada real no `flake/`. Tela conferida com o ok dela (app com registro temporário): `flake/` mostra os 5 repositórios com a branch atual; `boss2.0` mostra a lista de branches de sempre. E2E `main-branches` passa em toda a parte de branch e worktree e falha depois, na linha 108 (`open-bento-chat-button`), porque o chat está desligado desde o commit inicial (`chatFlags.ts:5`, `BENTO_CHAT_ENABLED = false`); a falha já existia antes desta mudança.
- Passada 3: diff revisado; `remove()`, `CloseTaskTabUseCase` e FF-06 intactos; sem dado pessoal no código; baseline `large-files` sem o adaptador.
