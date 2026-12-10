# PLANO - Central de Agentes

(O `PLANO.md` da raiz é de outra feature, branches/worktrees; este arquivo é só da Central de Agentes.)

## Fase 1 - Pedido
Uma tela "Agentes" (Configurações) mostra, em formato de fluxo e agrupada por workspace, todas as sessões do Claude CLI, com título, status real e aba. Clicar numa sessão leva ao workspace, à aba exata e ao terminal do Claude dessa aba.
Fora do escopo: o chat próprio do Bento (Modo A), criar/encerrar agentes pela central, histórico de conversas antigas do `~/.claude`, mexer no binário do Claude.
Decisão registrada: "agente" = a sessão do Claude CLI do terminal nativo (tmux `<sessão da aba>_claude`), uma por aba. O chat do Bento não entra (vive só na memória do renderer, não é o CLI).

## Fase 2 - Pesquisa (fatos confirmados)
- Workspaces: `Workspace` tem `projects[]` (core-domain/features/workspaces/domain/Workspace.ts:14-19); `WorkspaceRepository.findAll()` (domain/WorkspaceRepository.ts:4).
- Abas: `TaskTabRepository.findByProject(projectId)` (task-tabs/domain/TaskTabRepository.ts:4); cada aba guarda `id`, `workspaceId`, `projectId`, `title`, `index`, `branchName`, `isRootTab`, `tmuxSessionName`, `workspaceDirectory` (TaskTab.ts:6-19). A associação workspace -> projeto -> aba -> sessão tmux já existe, não precisa de estrutura nova.
- Sessão do Claude: o main cria `<tmuxSessionName>_claude` (ClaudeTerminalLauncher.ts, `CLAUDE_SESSION_SUFFIX`), no socket tmux do Bento (`resolveDefaultTmuxSocketPath`, TmuxCliSessionAdapter.ts:14). O `claude` roda como filho de um `sh` (pane_pid); depois que ele sai, o `exec $SHELL` deixa um shell no lugar.
- Estado real, medido no socket do Bento rodando agora: `tmux list-panes -a -F '...'` devolve `pane_title` (`✳ Claude Code` com o Claude ocioso), `session_activity` (epoch) e `pane_pid`; `ps --ppid <pane_pid>` mostra o processo `claude`. O título do pane é escrito pelo próprio Claude Code (título da conversa), então dá o "título" da sessão sem ler a saída.
- Regra do spec original: sem monitor de palavras-chave na saída. Por isso NÃO uso `capture-pane`; só metadados do tmux (título do pane, atividade) e a árvore de processos.
- Navegação: `App.tsx` guarda `activeSession {workspace, project}`; `ProjectIdeShellPage` carrega abas do projeto e ativa a `active` (useTaskTabsController.ts, bootstrap). Trocar de aba: `controller.switchTab(tabId)`. O modo terminal do Claude é estado local (`useClaudeTerminalMode`, `terminalMode`, `setTerminalMode`), e a sessão tmux sobrevive à troca (o Theia só faz attach).
- Menu de Configurações: `SettingsMenuPopover` dentro de `WindowNavbarControls`, usado em `ProjectIdeShellPage` e `WorkspacesOverviewPage`. As views do Theia ficam por cima do renderer; modais do shell avisam por `handleOverlayToggle` (useShellOverlays) para esconder as views.
- Equivalentes a imitar: feature `diagnostics` (main: infrastructure + ipc + index.ts; renderer: modal aberto pelo menu), contrato IPC em `shared/contracts/*-ipc.ts`, preload em `preload/index.ts`, ligação em `MainContainer.ts`.

Limitações do Claude CLI (honestas):
- Não há API de status. "Trabalhando" vem do título do pane (o Claude troca o `✳` por um quadro de spinner braille enquanto trabalha) e da atividade recente. O glyph exato do spinner [suposição]: vou tratar qualquer caractere braille U+2800-28FF como trabalhando, e validar na prática.
- "Aguardando interação" = Claude vivo e ocioso no prompt (acabou o turno, espera você). Não distingo "pediu permissão" de "terminou", pois isso exigiria ler a saída (proibido).
- "Finalizado" = a sessão tmux existe mas o processo `claude` saiu (sobrou o shell). Se a aba nunca abriu o Claude CLI: "não iniciado".
- A conversa não tem id estável exposto sem ler `~/.claude`; a identidade da sessão é o par (aba, sessão tmux), que é o que a navegação precisa.

## Fase 3 - Causa-raiz
n/a (feature nova).

## Fase 4 - Constitution e padrão
- C1 complexidade <= 10 por função; C2 <= 250 linhas úteis por arquivo (eslint.config.mjs, tests/fitness/code-quality-limits).
- C3 core-domain sem fs/path/electron/react (architecture-layers fitness).
- C4 features só se importam pelo `index.ts` (feature-boundaries fitness).
- C5 componentes React não chamam `window.bentoApi` (usar hook em `hooks/`).
- C6 sem `any`; `exactOptionalPropertyTypes` ligado (tsconfig.base.json).
- C7 IPC validado com zod; respostas `IpcResponse<T>`.
- C8 nenhuma credencial/conteúdo de conversa trafega: só título do pane, status e tempos.
- C9 português nas mensagens/UI; arquivos com grafia normal.
- Padrão: use case em `application/`, portas em `domain/`, adaptador em `infrastructure/` (main), IPC em `ipc/`, DI em `MainContainer.ts`; UI no estilo Bento (cards `rounded-xl`, `bg-[#1e2026]`, pílulas), não o visual do Code Review.
- Restrição da usuária: não abrir janela/e2e sem autorização. A validação visual fica para ela, e eu rodo e2e só se ela liberar.

## Fase 5 - Estratégias
A) Só ler do tmux no renderer: impossível, o renderer não acessa tmux.
B) Polling no main por IPC (`agents:list`) com sondagem tmux + `ps`, renderer consulta a cada 2 s com o modal aberto. Simples, reflete o estado real, sem estado duplicado.
C) Hooks do Claude Code (`~/.claude/settings.json`, eventos Stop/Notification) gravando arquivos de status. Dá "pediu permissão" de verdade, mas altera a configuração global dela e cria uma estrutura paralela.
Escolha: B. Atende "estado real, não armazenado", respeita a regra de não ler a saída, reaproveita tmux/tabs/workspaces. C fica como evolução opcional se ela quiser distinguir "pediu permissão".
Risco: o glyph do spinner. Mitigação: heurística dupla (braille OU atividade < 3 s com título fora do padrão ocioso), isolada em uma função pura com testes e fácil de ajustar. Reversão: a feature é aditiva (um item de menu, uma feature nova); remover o item e a feature desfaz tudo.

## Fase 6 - Tarefas

### T1 - Domínio `agents` (core-domain)
Regras: C3, C6. Arquivos: `packages/core-domain/src/features/agents/{domain/AgentStatus.ts,domain/AgentSessionProbe.ts,application/ListAgentsOverviewUseCase.ts,application/AgentsDto.ts,index.ts,domain/AgentStatus.spec.ts,application/ListAgentsOverviewUseCase.spec.ts}`, exportar no `packages/core-domain/src/index.ts`.
- [ ] T1.1 `AgentStatus.ts`:
```ts
export type AgentStatus = 'working' | 'waiting' | 'finished' | 'not_started';

export interface AgentProbe {
  readonly sessionExists: boolean;
  readonly claudeRunning: boolean;
  readonly paneTitle: string;
  /** epoch em segundos da última atividade da sessão; 0 = desconhecida */
  readonly lastActivityEpochSec: number;
}

const IDLE_GLYPH = '✳';
const RECENT_SECONDS = 3;

function startsWithBraille(title: string): boolean {
  const code = title.codePointAt(0) ?? 0;
  return code >= 0x2800 && code <= 0x28ff;
}

export function deriveAgentStatus(probe: AgentProbe, nowEpochSec: number): AgentStatus {
  if (!probe.sessionExists) {
    return 'not_started';
  }
  if (!probe.claudeRunning) {
    return 'finished';
  }
  const idle = probe.paneTitle.startsWith(IDLE_GLYPH);
  const recent = nowEpochSec - probe.lastActivityEpochSec <= RECENT_SECONDS;
  return startsWithBraille(probe.paneTitle) || (!idle && recent) ? 'working' : 'waiting';
}

/** Título da conversa, sem o glyph de estado que o Claude põe na frente. */
export function parseAgentTitle(paneTitle: string): string | null {
  const title = paneTitle.replace(/^[⠀-⣿✳*·\s]+/u, '').trim();
  return title.length > 0 && title !== 'Claude Code' ? title : null;
}
```
- [ ] T1.2 `AgentSessionProbe.ts` (porta):
```ts
import { type AgentProbe } from './AgentStatus';

export interface AgentSessionProbe {
  /** Uma sondagem para todas as abas; a chave é o `tmuxSessionName` da aba. */
  probeAll(tmuxSessionNames: ReadonlyArray<string>): Promise<ReadonlyMap<string, AgentProbe>>;
}
```
- [ ] T1.3 `AgentsDto.ts`:
```ts
import { type AgentStatus } from '../domain/AgentStatus';

export interface AgentNodeDto {
  readonly tabId: string;
  readonly tabIndex: number;
  readonly tabTitle: string;
  readonly branchName: string | null;
  readonly isRootTab: boolean;
  readonly title: string;
  readonly status: AgentStatus;
  readonly lastActivityAt: string | null;
}
export interface AgentProjectDto { readonly projectId: string; readonly projectName: string; readonly agents: ReadonlyArray<AgentNodeDto>; }
export interface AgentWorkspaceDto { readonly workspaceId: string; readonly workspaceName: string; readonly projects: ReadonlyArray<AgentProjectDto>; }
export interface AgentsOverviewDto { readonly generatedAt: string; readonly workspaces: ReadonlyArray<AgentWorkspaceDto>; }
```
- [ ] T1.4 `ListAgentsOverviewUseCase.ts`:
```ts
import { type TaskTab } from '../../task-tabs/domain/TaskTab';
import { type TaskTabRepository } from '../../task-tabs/domain/TaskTabRepository';
import { type Workspace } from '../../workspaces/domain/Workspace';
import { type WorkspaceRepository } from '../../workspaces/domain/WorkspaceRepository';
import { deriveAgentStatus, parseAgentTitle, type AgentProbe } from '../domain/AgentStatus';
import { type AgentSessionProbe } from '../domain/AgentSessionProbe';
import { type AgentNodeDto, type AgentsOverviewDto, type AgentWorkspaceDto } from './AgentsDto';

const NO_SESSION: AgentProbe = { sessionExists: false, claudeRunning: false, paneTitle: '', lastActivityEpochSec: 0 };

export class ListAgentsOverviewUseCase {
  public constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly tabs: TaskTabRepository,
    private readonly probe: AgentSessionProbe,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(): Promise<AgentsOverviewDto> {
    const now = this.now();
    const all = await this.workspaces.findAll();
    const tabsByProject = await this.loadTabs(all);
    const names = [...tabsByProject.values()].flat().map((tab) => tab.tmuxSessionName);
    const probes = await this.probe.probeAll(names);
    const nowSec = Math.floor(now.getTime() / 1000);
    const toNode = (tab: TaskTab): AgentNodeDto => this.toNode(tab, probes.get(tab.tmuxSessionName) ?? NO_SESSION, nowSec);
    return {
      generatedAt: now.toISOString(),
      workspaces: all.map((workspace): AgentWorkspaceDto => ({
        workspaceId: workspace.id,
        workspaceName: workspace.name.value,
        projects: workspace.projects.map((project) => ({
          projectId: project.id,
          projectName: project.name,
          agents: (tabsByProject.get(project.id) ?? []).map(toNode)
        }))
      }))
    };
  }

  private async loadTabs(all: ReadonlyArray<Workspace>): Promise<Map<string, ReadonlyArray<TaskTab>>> {
    const result = new Map<string, ReadonlyArray<TaskTab>>();
    for (const project of all.flatMap((workspace) => workspace.projects)) {
      const tabs = await this.tabs.findByProject(project.id);
      result.set(project.id, [...tabs].sort((a, b) => a.index - b.index));
    }
    return result;
  }

  private toNode(tab: TaskTab, probe: AgentProbe, nowSec: number): AgentNodeDto {
    return {
      tabId: tab.id,
      tabIndex: tab.index,
      tabTitle: tab.title.value,
      branchName: tab.branchName,
      isRootTab: tab.isRootTab,
      title: parseAgentTitle(probe.paneTitle) ?? tab.title.value,
      status: deriveAgentStatus(probe, nowSec),
      lastActivityAt: probe.lastActivityEpochSec > 0 ? new Date(probe.lastActivityEpochSec * 1000).toISOString() : null
    };
  }
}
```
(ajustar getters reais de `Workspace.name`/`Project.name`/`TaskTab.title` ao ler os arquivos; pode ser `.value` ou string.)
- [ ] T1.5 specs: `AgentStatus.spec.ts` cobre: sem sessão -> not_started; sessão sem claude -> finished; `✳ x` + atividade antiga -> waiting; `⠂ x` -> working; título sem glyph + atividade < 3 s -> working; `parseAgentTitle('✳ Refatorar login')` = 'Refatorar login' e `'✳ Claude Code'` = null. `ListAgentsOverviewUseCase.spec.ts` com repositórios e probe falsos: agrupa por workspace/projeto, ordena por índice, aba sem sessão = not_started e título cai no da aba.
Aceite: `yarn test:unit -- agents` verde; core-domain não importa fs/electron (fitness verde).
Verificação: `yarn typecheck && yarn test:unit && yarn test:fitness`.

### T2 - Sondagem tmux (main)
Regras: C1, C2, C4, C8. Arquivos: `packages/desktop-shell/src/main/features/agents/{index.ts,infrastructure/TmuxAgentProbe.ts,infrastructure/TmuxAgentProbe.spec.ts}`; exportar `CLAUDE_SESSION_SUFFIX` em `main/features/task-tabs/index.ts` (se ainda não for público).
- [ ] T2.1 `TmuxAgentProbe.ts`:
```ts
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { type AgentProbe, type AgentSessionProbe } from '@bento/core-domain';
import { CLAUDE_SESSION_SUFFIX } from '../../task-tabs';

const execFileAsync = promisify(execFile);
const PANE_FORMAT = '#{session_name}\t#{pane_pid}\t#{session_activity}\t#{pane_title}';

export interface PaneRow { readonly session: string; readonly pid: number; readonly activity: number; readonly title: string; }

export function parsePaneRows(output: string): PaneRow[] {
  return output.split('\n').flatMap((line) => {
    const [session, pid, activity, ...title] = line.split('\t');
    if (!session || !pid || !activity) {
      return [];
    }
    return [{ session, pid: Number(pid), activity: Number(activity), title: title.join('\t') }];
  });
}

/** Conjunto de pids que têm um filho chamado `claude`. */
export function parentsOfClaude(psOutput: string): Set<number> {
  const parents = new Set<number>();
  for (const line of psOutput.split('\n')) {
    const [, ppid, comm] = line.trim().split(/\s+/);
    if (comm === 'claude' && ppid) {
      parents.add(Number(ppid));
    }
  }
  return parents;
}

export class TmuxAgentProbe implements AgentSessionProbe {
  public constructor(private readonly socketPath: string, private readonly tmuxBinary = '/usr/bin/tmux') {}

  public async probeAll(names: ReadonlyArray<string>): Promise<ReadonlyMap<string, AgentProbe>> {
    const [panes, claudeParents] = await Promise.all([this.listPanes(), this.listClaudeParents()]);
    const bySession = new Map(panes.map((row) => [row.session, row]));
    const result = new Map<string, AgentProbe>();
    for (const name of names) {
      const row = bySession.get(`${name}${CLAUDE_SESSION_SUFFIX}`);
      if (row) {
        result.set(name, {
          sessionExists: true,
          claudeRunning: claudeParents.has(row.pid),
          paneTitle: row.title,
          lastActivityEpochSec: row.activity
        });
      }
    }
    return result;
  }

  private async listPanes(): Promise<PaneRow[]> {
    try {
      const { stdout } = await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'list-panes', '-a', '-F', PANE_FORMAT]);
      return parsePaneRows(stdout);
    } catch {
      return [];
    }
  }

  private async listClaudeParents(): Promise<Set<number>> {
    try {
      const { stdout } = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=,comm=']);
      return parentsOfClaude(stdout);
    } catch {
      return new Set();
    }
  }
}
```
- [ ] T2.2 `index.ts`: `export { TmuxAgentProbe } from './infrastructure/TmuxAgentProbe'; export { AgentsIpcController } from './ipc/AgentsIpcController';`
- [ ] T2.3 spec: `parsePaneRows` (linha válida, título com tab, linha vazia), `parentsOfClaude` (acha o pai do `claude`, ignora outros).
Aceite: testes verdes; sem `capture-pane` no código (`grep -rn capture-pane packages` vazio).

### T3 - IPC e preload
Regras: C7. Arquivos: `shared/contracts/agents-ipc.ts`, `main/features/agents/ipc/AgentsIpcController.ts`, `shared/contracts/workspaces-ipc.ts` (tipo `BentoApi.agents`), `preload/index.ts`, `main/bootstrap/MainContainer.ts`.
- [ ] T3.1 contrato: `export const AGENTS_IPC_CHANNELS = { LIST: 'bento:agents:list' } as const;` e `AgentsBridgeApi { list(): Promise<IpcResponse<AgentsOverviewDto>> }`; incluir `agents: AgentsBridgeApi` em `BentoApi`.
- [ ] T3.2 controller: `ipcMain.handle(LIST, async () => ({ ok: true, data: await useCase.execute() }))` com try/catch retornando `{ok:false, error:{code:'UNEXPECTED_ERROR', message}}` (padrão de `CodeReviewIpcController`).
- [ ] T3.3 preload: `agents: { list: () => ipcRenderer.invoke(AGENTS_IPC_CHANNELS.LIST) }`.
- [ ] T3.4 `MainContainer.ts`: instanciar `new ListAgentsOverviewUseCase(workspaceRepo, taskTabRepo, new TmuxAgentProbe(tmuxSocketPath))`, `new AgentsIpcController(useCase)` e chamar `.register()` em `registerIpcHandlers`. Se passar de 250 linhas, mover para `bootstrap/buildAgents.ts` (como `buildClaudeTerminal.ts`).
Aceite: `yarn typecheck && yarn lint`.

### T4 - Hook e estilos de status (renderer)
Regras: C5. Arquivos: `renderer/features/agents/{index.ts,hooks/useAgentsOverview.ts,components/agentStatusStyle.ts}`.
- [ ] T4.1 `useAgentsOverview(open)`: ao abrir, busca e repete a cada 2 s enquanto `open` (para ao fechar); guarda `overview`, `error`, `loading`; evita rerender se o JSON é igual (mesmo truque do `useCodeReviewController`).
- [ ] T4.2 `agentStatusStyle.ts`:
```ts
import { type AgentStatus } from '@bento/core-domain';

export const AGENT_STATUS: Record<AgentStatus, { label: string; dot: string; ring: string; pulse: boolean }> = {
  working:     { label: 'Trabalhando',        dot: 'bg-emerald-400', ring: 'border-emerald-400/40', pulse: true  },
  waiting:     { label: 'Aguardando você',    dot: 'bg-amber-400',   ring: 'border-amber-400/40',   pulse: false },
  finished:    { label: 'Finalizado',         dot: 'bg-sky-400',     ring: 'border-sky-400/30',     pulse: false },
  not_started: { label: 'Sem sessão',         dot: 'bg-zinc-600',    ring: 'border-white/10 border-dashed', pulse: false }
};
```
Aceite: typecheck verde.

### T5 - Central de Agentes (UI em fluxo)
Regras: C1, C2, C5, C9. Arquivos: `renderer/features/agents/components/{AgentsCenterModal.tsx,AgentFlowLane.tsx,AgentNode.tsx,AgentsSummaryBar.tsx}`.
- [ ] T5.1 `AgentNode.tsx`: botão `rounded-xl border bg-[#1e2026]` com ponto de status (`bento-breathe` se `pulse`), título do agente (truncado), linha "Aba N · branch", rótulo do status e "há X" (função `ago`), `data-testid="agent-node-<tabId>"`. `onClick` chama `onSelect({workspaceId, projectId, tabId})`.
- [ ] T5.2 `AgentFlowLane.tsx`: um cartão por workspace: cabeçalho (nome, contagem de ativos) e, por projeto, uma fileira em fluxo: `AgentNode`s ligados por um conector (`<span className="h-px w-5 bg-white/15" />` + seta `›`) na ordem das abas (aba 1 = raiz primeiro); `flex-wrap` para quebrar em telas estreitas; projeto sem abas mostra "nenhuma aba aberta".
- [ ] T5.3 `AgentsSummaryBar.tsx`: chips com contagem por status (trabalhando, aguardando, finalizados) que filtram os nós; "Todos" limpa o filtro.
- [ ] T5.4 `AgentsCenterModal.tsx`: overlay no padrão dos outros modais (`fixed inset-0 z-50 bg-black/55`, painel `max-w-5xl h-[min(84vh,100vh-2rem)]`), título "Agentes", barra de resumo, lanes com rolagem, estado vazio ("Nenhuma sessão do Claude CLI ainda. Abra o Claude CLI em uma aba."), erro, fechar com Esc/clique fora. Props: `open`, `onClose`, `onSelect`.
Aceite: typecheck/lint; sem `window.bentoApi` em componentes.

### T6 - Entrada no menu e navegação
Regras: C4, C5. Arquivos: `shared/ui/SettingsMenuPopover.tsx`, `shared/ui/WindowNavbarControls.tsx`, `task-tabs/hooks/useShellOverlays.ts`, `task-tabs/components/ProjectIdeShellPage.tsx`, `workspaces/components/WorkspacesOverviewPage.tsx`, `App.tsx`, `task-tabs/hooks/useClaudePanelLayout.ts`.
- [ ] T6.1 menu: item "Agentes" (ícone `Workflow` do lucide) com `data-testid="settings-menu-agents"`, prop `onOpenAgents`, repassada por `WindowNavbarControls`.
- [ ] T6.2 `App.tsx`: estado `focusRequest: { tabId: string; nonce: number } | null`; função `openAgent({workspaceId, projectId, tabId})`: `window.bentoApi.workspaces.list()` (num hook `useAgentNavigation` em `features/agents/hooks`), acha workspace e projeto, faz `setActiveSession({workspace, project})` e `setFocusRequest({tabId, nonce: Date.now()})`.
- [ ] T6.3 `ProjectIdeShellPage` aceita `focusRequest` e `onFocusHandled`: quando as abas do projeto estiverem carregadas e contiverem `tabId`, chama `controller.switchTab(tabId)` e liga o modo terminal (`claudeCli.setTerminalMode(true)`), depois `onFocusHandled()`. Se a aba não existir mais, mostra erro "A aba desse agente não existe mais" e não muda nada.
- [ ] T6.4 `ProjectIdeShellPage` e `WorkspacesOverviewPage` renderizam `AgentsCenterModal`; no shell, `useShellOverlays` ganha `agentsOpen/openAgents/closeAgents` e chama `handleOverlayToggle` para esconder as views do Theia.
- [ ] T6.5 expor `setTerminalMode` em `useClaudePanelLayout` se ainda não for exposto.
Aceite: abrir Agentes do menu, clicar num nó de outro projeto/workspace leva à aba certa com o terminal do Claude visível; clicar num nó da aba atual só liga o terminal.

### T7 - Testes e documentação
- [ ] T7.1 e2e `tests/e2e/agents-center.e2e.spec.ts` (NÃO rodar sem autorização): cria sessão tmux `<tab>_claude` falsa com `sh -c "sleep 60"` e título `✳ Teste`, abre Configurações > Agentes e vê o nó "Teste" com "Aguardando você"; clica e confere a aba ativa.
- [ ] T7.2 `docs/central-de-agentes.md`: o que cada status significa, de onde vem, limites (spinner, "pediu permissão", sessões antigas).
- [ ] T7.3 memória do projeto: decisão "agente = sessão tmux do Claude CLI; status por título do pane + processo, sem ler a saída".

## Rastreio requisito -> tarefa
- Todos os workspaces e sessões por workspace: T1.4, T5.2.
- Título, status, chat/sessão, workspace por sessão: T1.1, T1.4, T5.1.
- Em execução x finalizado x aguardando: T1.1, T2.1, T4.2.
- Visual de fluxo: T5.2.
- Clicar e ir ao workspace/aba exata com o terminal do Claude: T6.2, T6.3.
- Estado real, não armazenado: T2.1 + polling T4.1.
- Local em Configurações > Agentes: T6.1.
- Reaproveitar o que existe, sem estrutura paralela: usa tabs/workspaces/tmux existentes (Fase 2).
- Limitações do CLI avaliadas: Fase 2 e T7.2.

## Fase 7/8 - fica para depois da sua aprovação
Validação: `yarn check:all` (3 passadas); a passada visual e o e2e só com a sua autorização, por causa da janela.
