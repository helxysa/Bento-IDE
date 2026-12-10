# Plano — Quadro Excalidraw na Central de Agentes

Fluxo `/dev-workflow`. A Heloysa autorizou seguir da fase 6 direto para a 7.

## Fase 1 — Pedido

1. Problema: a Central de Agentes só tem a visão em lista (todos os workspaces). Resultado: uma segunda visão, "Quadro", alternável na própria Central, com um Excalidraw que mostra só os agentes do workspace aberto como cartões de fluxograma (título, aba, status, origem). Clicar leva à aba. O resto do quadro é livre e fica salvo por workspace.
2. Quem é afetado: quem usa a Central dentro de um projeto (shell da IDE).

Fora do escopo
- Mudar como agentes são descobertos (tmux/ps), o polling, o DTO ou a navegação.
- Quadro na tela inicial (lista de workspaces): lá não existe "workspace aberto", então o botão de alternar só aparece dentro do shell.
- Fontes do Excalidraw embutidas no app (ver sugestões).
- Apagar o quadro quando o workspace é removido (ver sugestões).

Decisões tomadas (sem pergunta, padrão sensato)
- D1 Cartões: agente ativo ganha cartão. Se ele encerra, o cartão fica cinza ("Encerrado") no lugar onde a pessoa deixou. Se a aba é fechada, o cartão sai.
- D2 Navegação: o cartão tem link (ícone ↗ do Excalidraw). Clicar no link chama a navegação que já existe. Clique simples continua selecionando/arrastando, senão não dá para arrumar o quadro.
- D3 Esc só fecha a Central na visão Lista; no Quadro o Esc é do Excalidraw (desmarcar, sair do texto). Fecha pelo ✕ ou clique fora.
- D4 Filtrar no renderer, a partir do mesmo `agents.list()`: nada novo no main para listar.

Portão: ok.

## Fase 2 — Pesquisa (fatos com arquivo:linha)

(1) Como a Central obtém agentes de todos os workspaces
- `ListAgentsOverviewUseCase.execute` lê todos os workspaces (`packages/core-domain/src/features/agents/application/ListAgentsOverviewUseCase.ts:24`), as abas de cada projeto (`:47-59`) e sonda o tmux de uma vez (`:26-27`, `TmuxAgentProbe`).
- Ligado em `packages/desktop-shell/src/main/bootstrap/buildAgents.ts:15-23`, exposto no canal `bento:agents:list` (`main/features/agents/ipc/AgentsIpcController.ts:9`), preload `preload/index.ts:177-179`.
- Renderer: `useAgentsOverview` consulta a cada 2 s só com a Central aberta e só troca o estado se `workspaces` mudou (`renderer/features/agents/hooks/useAgentsOverview.ts:18-31,44`).

(2) Associação agente-aba-workspace
- DTO aninhado workspace → projeto → agente (`core-domain/.../application/AgentsDto.ts:3-29`); o agente é a aba (`tabId`, `tabIndex`, `tabTitle`, `branchName`, `isRootTab`), status `active|inactive` (`domain/AgentStatus.ts:2,13-15`), título vindo do `pane_title` (`ListAgentsOverviewUseCase.ts:70`).
- O alvo de navegação é `{workspaceId, projectId, tabId}` (`renderer/features/agents/types.ts:2-6`), montado em `AgentFlowLane.tsx:35-41`.

(3) Filtrar só o workspace atual
- O shell recebe o workspace aberto (`task-tabs/components/ProjectIdeShellPage.tsx:29`) e já o passa ao `ShellModals` (`:236`, `ShellModals.tsx:14,26`), que renderiza a Central (`ShellModals.tsx:46`). Basta passar `workspace` à Central e escolher `overview.workspaces.find(id)`.

(4) Reutilizar a navegação
- `onSelect(target)` da Central → `useAgentsCenter`/`useAgentSelection` (`task-tabs/hooks/useAgentFocus.ts:51-65,82-99`): fecha a Central sem restaurar (`useShellOverlays.ts:76`), troca de aba no mesmo projeto ou pede ao `App` (`App.tsx:25-35`), que abre o projeto e foca a aba (`useAgentFocus.ts:25-41`). O quadro só chama o mesmo `onSelect`.

(5) Onde encaixar o Excalidraw
- A Central é React no renderer do Electron (`desktop-shell`), não Theia. O Excalidraw é componente React: entra como segunda visão dentro de `AgentsCenterModal.tsx:88-95`. Nada muda no Theia (`ide-workbench`), então não precisa de `yarn build:ide`.
- Renderer via electron-vite com `@vitejs/plugin-react` (`desktop-shell/electron.vite.config.ts:29-36`), sem CSP (`renderer/index.html`). React 18.3.1 instalado.

(6) Persistir por workspace
- Padrão de arquivo JSON: `writeJsonAtomically` 0600/0700 (`main/shared/jsonFile.ts:6-12`), pasta de config `resolveEnvOrConfigFile` (`main/bootstrap/bentoPaths.ts:25-31`), equivalente completo em tools-settings (repositório `JsonFileToolsSettingsRepository.ts`, use cases `ToolsSettingsUseCases.ts`, IPC com zod `ToolsSettingsIpcController.ts`).
- Escolha: um arquivo `~/.config/bento/agent-boards/<workspaceId>.excalidraw` por workspace (é um `.excalidraw` válido, abre no excalidraw.com). Imagens coladas vão dentro (`files`).

Excalidraw (verificado no registro e no tarball, em scratchpad)
- `@excalidraw/excalidraw` 0.18.1 (latest), licença MIT, peer `react ^17.0.2 || ^18.2.0 || ^19` (ok com 18.3.1).
- ESM puro, `exports` com `development|production`, CSS em `@excalidraw/excalidraw/index.css`, tipos próprios em `dist/types` (resolvem com `moduleResolution: Bundler`, `tsconfig.base.json`). Sem `process.env` no build de produção.
- Fontes: sem `window.EXCALIDRAW_ASSET_PATH` ele baixa as fontes do CDN (esm.sh). Offline cai para a fonte do sistema; o quadro funciona.
- API usada: `Excalidraw`, `convertToExcalidrawElements(skeletons, { regenerateIds: false })`, `serializeAsJSON(..., 'local')` (mantém imagens), `hashElementsVersion`, `CaptureUpdateAction.NEVER`, props `onChange`, `onLinkOpen`, `excalidrawAPI`, `initialData`, `theme`, `langCode="pt-BR"` (há `locales/pt-BR`).
- Política de dependências na constitution: não existe regra; só R11/R25 (testes e build). Adiciono a dependência só no `desktop-shell`.

Efeitos colaterais
- `AgentsIpcController` ganha 2 canais; `BentoApi.agents` ganha 2 métodos (contrato `shared/contracts/agents-ipc.ts`).
- `AgentsCenterModal` é usada também na tela inicial (`WorkspacesOverviewPage.tsx:218`): sem `currentWorkspace` ela fica idêntica à de hoje.
- `WorkspacesOverviewPage.tsx` e `ProjectIdeShellPage.tsx` estão nas baselines de tamanho: não serão tocados.
- Testes que cobrem: `ListAgentsOverviewUseCase.spec.ts`, `TmuxAgentProbe*.spec.ts` (não mudam).

Lacunas
- Sem git no projeto: sem histórico.
- Baseline vermelho antes de mexer: `BrowserPreview.integration.spec.ts` falha porque a porta 41240 está em uso pelo Chromium do navegador do Bento que está aberto agora (`electron-vite preview` rodando, perfil `/tmp/bento-browser-*/tab5`). Não é teste órfão e não é meu; não vou matar.

## Fase 3 — Causa

n/a (feature nova). Comportamento existente tocado: só a Central ganha a alternância; a lista continua igual.

## Fase 4 — Regras que se aplicam

- C1 R1: `core-domain` puro (use cases e porta sem fs/zod). `constitution.md:7`
- C2 R3: `.tsx` não chama `window.bentoApi`; só hooks em `hooks/`. `:9`
- C3 R4/FF-02: entre features só pelo `index.ts`. `:10`
- C4 R5/FF-13: regra no core, adaptador em `infrastructure/`, IPC chama use case, montagem no bootstrap. `:11`
- C5 R6/FF-12: usar `respond`, `isFileNotFound`, `writeJsonAtomically` de `main/shared`. `:12`
- C6 R8/R27/FF-16: ≤250 linhas, função ≤60 (componente ≤120), ≤4 parâmetros, complexidade ≤10. `:16,23`
- C7 R9: sem `any`; `exactOptionalPropertyTypes`. `:17`
- C8 R10: só `eslint-disable-next-line react-hooks/exhaustive-deps`. `:18`
- C9 R11/R34/FF-23: use cases e repositório com teste. `:19,30`
- C10 R13/FF-07: payload `unknown` validado com zod; responde `IpcResponse`. `:34`
- C11 R15/FF-09: arquivo 0600, pasta 0700. `:36`
- C12 R18: nada de conversa em log; mensagens de erro não ecoam conteúdo do arquivo. `:39`
- C13 R21/R29/FF-15/FF-18: visual do system design (tmux, fonte do app, cores da paleta, sem chips). `:43`, `system-design.md`
- C14 R22: textos em português, rótulos com maiúscula. `:44`
- C15 R23/R25: sem janela; `yarn check:all` + `yarn build`; sem Chromium órfão. `:47,49`
- C16 R30/FF-19: sem órfão nem export sem uso. `:26`
- C17 R33/FF-22: nomes `*UseCases.ts`, `JsonFile*Repository`, `*IpcController`, hooks em `hooks/`, `.tsx` PascalCase. `:29`
- C18 CLAUDE.md: regra nova checável vira fitness. Regra nova: o Excalidraw só entra por import dinâmico (o pacote é grande e não pode pesar a abertura do app) → FF-24 e R35.

Padrão de código observado
- Comentário de uma linha em português no topo de cada função/classe exportada; erros `throw new Error('...')` em português; testes vitest com `describe` em português, repositórios testados em pasta temporária (`JsonFileToolsSettingsRepository.spec.ts`), use cases com repositórios em memória (`ToolsSettingsUseCases.spec.ts`).
- Renderer: hooks devolvem objetos simples, `useCallback`, `window.setInterval/clearInterval`; Tailwind com `text-[11px]`, `border-white/[0.08]`, `bg-[#1b1d23]`.

## Fase 5 — Estratégias

E1 (escolhida) — Excalidraw dentro da Central + arquivo por workspace no main
- Toggle "Lista | Quadro" no cabeçalho da Central, só quando há workspace aberto. O quadro filtra o mesmo overview pelo workspace, sincroniza cartões com ids estáveis (`bento-agent-<tabId>`) preservando posição/tamanho, e salva via IPC num `.excalidraw` por workspace.
- Arquivos: core (porta + 2 use cases + spec), main (repositório + spec, IPC, bootstrap), contrato/preload, renderer (toggle, 2 componentes, 3 hooks, módulo puro + spec), fitness, docs.
- Risco: médio (biblioteca nova, não dá para ver na tela sem abrir janela). Custo: médio. Reverter: remover a dependência e os arquivos novos; as edições em arquivos existentes são poucas linhas.

E2 — Persistir no `localStorage` do renderer
- Menos código (sem IPC/core). Mas imagens coladas estouram a cota (~5–10 MB), o dado fica fora da pasta de config do Bento (sem 0600) e foge do padrão R5. Descartada.

E3 — Quadro como widget do Theia (`ide-workbench`)
- Ficaria dentro da IDE, mas a Central e a navegação vivem no renderer do shell; exigiria ponte nova Theia↔shell e duplicaria a navegação. Viola "não criar nova integração". Descartada.

Por que E1: cumpre todas as Cn, reaproveita overview, polling e navegação sem tocar neles, segue o padrão tools-settings para persistência e é fácil de testar (lógica do quadro em módulo puro).

Riscos e reversão
- Bundle: o Excalidraw entra em chunk separado por `import()` dinâmico (FF-24 garante). Reverter: apagar `AgentBoard*`, `useAgentBoard*`, `useExcalidrawLib`, `agentBoardScene*`, `AgentsViewToggle`, `JsonFileAgentBoardRepository*`, `AgentBoard*` do core, FF-24; desfazer as linhas em `AgentsCenterModal`, `ShellModals`, `agents-ipc`, preload, `AgentsIpcController`, `buildAgents`, `MainContainer`, `agents/index.ts` (core); `yarn workspace @bento/desktop-shell remove @excalidraw/excalidraw`.
- Arrastar um cartão no exato instante em que o status muda pode fazer o cartão "pular" (a sincronização regenera os cartões com a posição atual). Aceito: só acontece quando algo visível no cartão muda.

## Fase 6 — Tarefas

### T1 - Adicionar a dependência do Excalidraw
Objetivo: instalar `@excalidraw/excalidraw@0.18.1` no desktop-shell.
Regras: C15
Arquivos: packages/desktop-shell/package.json (editar), yarn.lock (editar)
Depende de: nenhuma

Subtarefas
- [x] T1.1 `yarn workspace @bento/desktop-shell add @excalidraw/excalidraw@0.18.1`

Critérios de aceite
- [x] `node_modules/@excalidraw/excalidraw/package.json` com versão 0.18.1
- [x] `yarn typecheck` continua verde

Verificação da tarefa: `grep version node_modules/@excalidraw/excalidraw/package.json && yarn typecheck`

### T2 - Criar porta e use cases do quadro no core
Objetivo: carregar/salvar o quadro só de um workspace que existe.
Regras: C1, C9, C17
Arquivos: core-domain/src/features/agents/domain/AgentBoardPorts.ts (criar), .../application/AgentBoardUseCases.ts (criar), .../application/AgentBoardUseCases.spec.ts (criar), .../agents/index.ts (editar)
Depende de: nenhuma

Subtarefas
- [x] T2.1 Porta
      Arquivo: packages/core-domain/src/features/agents/domain/AgentBoardPorts.ts
      Código:
      ```ts
      /** Onde fica o quadro (cena do Excalidraw) da Central de Agentes de cada workspace. */
      export interface AgentBoardRepository {
        /** Cena serializada do workspace, ou null se ele ainda não tem quadro. */
        load(workspaceId: string): Promise<string | null>;
        save(workspaceId: string, scene: string): Promise<void>;
      }
      ```
- [x] T2.2 Use cases
      Arquivo: packages/core-domain/src/features/agents/application/AgentBoardUseCases.ts
      Código:
      ```ts
      import { type WorkspaceRepository } from '../../workspaces';
      import { type AgentBoardRepository } from '../domain/AgentBoardPorts';

      async function requireWorkspace(workspaces: WorkspaceRepository, workspaceId: string): Promise<void> {
        if (!(await workspaces.findById(workspaceId))) {
          throw new Error('Workspace não encontrado para o quadro de agentes.');
        }
      }

      /** Cada workspace tem o seu quadro: só abre o do workspace pedido, e só se ele existe. */
      export class LoadAgentBoardUseCase {
        public constructor(
          private readonly workspaces: WorkspaceRepository,
          private readonly boards: AgentBoardRepository
        ) {}

        public async execute(workspaceId: string): Promise<string | null> {
          await requireWorkspace(this.workspaces, workspaceId);
          return this.boards.load(workspaceId);
        }
      }

      /** Grava o quadro no arquivo do próprio workspace; um workspace nunca escreve no de outro. */
      export class SaveAgentBoardUseCase {
        public constructor(
          private readonly workspaces: WorkspaceRepository,
          private readonly boards: AgentBoardRepository
        ) {}

        public async execute(workspaceId: string, scene: string): Promise<void> {
          await requireWorkspace(this.workspaces, workspaceId);
          await this.boards.save(workspaceId, scene);
        }
      }
      ```
- [x] T2.3 Exportar no índice da feature
      Arquivo: packages/core-domain/src/features/agents/index.ts (fim)
      Código:
      ```ts
      export type { AgentBoardRepository } from './domain/AgentBoardPorts';
      export { LoadAgentBoardUseCase, SaveAgentBoardUseCase } from './application/AgentBoardUseCases';
      ```
- [x] T2.4 Teste
      Arquivo: packages/core-domain/src/features/agents/application/AgentBoardUseCases.spec.ts
      Código:
      ```ts
      import { describe, expect, it } from 'vitest';
      import { type Workspace, type WorkspaceRepository } from '../../workspaces';
      import { type AgentBoardRepository } from '../domain/AgentBoardPorts';
      import { LoadAgentBoardUseCase, SaveAgentBoardUseCase } from './AgentBoardUseCases';

      function workspaces(...ids: string[]): WorkspaceRepository {
        return {
          findAll: async () => [],
          findById: async (id) => (ids.includes(id) ? ({ id } as unknown as Workspace) : null),
          save: async () => undefined,
          delete: async () => undefined
        };
      }

      function memoryBoards(): AgentBoardRepository & { readonly files: Map<string, string> } {
        const files = new Map<string, string>();
        return {
          files,
          load: async (id) => files.get(id) ?? null,
          save: async (id, scene) => void files.set(id, scene)
        };
      }

      describe('quadro de agentes por workspace', () => {
        it('workspace sem quadro abre vazio (null)', async () => {
          const load = new LoadAgentBoardUseCase(workspaces('w1'), memoryBoards());
          expect(await load.execute('w1')).toBeNull();
        });

        it('cada workspace lê só o que foi salvo nele', async () => {
          const boards = memoryBoards();
          const repo = workspaces('w1', 'w2');
          await new SaveAgentBoardUseCase(repo, boards).execute('w1', '{"a":1}');
          const load = new LoadAgentBoardUseCase(repo, boards);
          expect(await load.execute('w1')).toBe('{"a":1}');
          expect(await load.execute('w2')).toBeNull();
        });

        it('workspace que não existe: recusa e não grava nada', async () => {
          const boards = memoryBoards();
          const save = new SaveAgentBoardUseCase(workspaces('w1'), boards);
          await expect(save.execute('w9', '{}')).rejects.toThrow('Workspace não encontrado');
          await expect(new LoadAgentBoardUseCase(workspaces('w1'), boards).execute('w9')).rejects.toThrow('Workspace');
          expect(boards.files.size).toBe(0);
        });
      });
      ```

Critérios de aceite
- [x] `yarn vitest run packages/core-domain/src/features/agents` verde
- [x] workspace inexistente rejeita e não grava (teste acima)
- [x] nada no `ListAgentsOverviewUseCase` mudou

Verificação da tarefa: `yarn workspace @bento/core-domain typecheck && yarn vitest run packages/core-domain/src/features/agents`

### T3 - Criar o repositório em arquivo, IPC e montagem no main
Objetivo: `.excalidraw` por workspace (0600/0700) e dois canais validados com zod.
Regras: C4, C5, C9, C10, C11, C12, C17
Arquivos: main/features/agents/infrastructure/JsonFileAgentBoardRepository.ts (criar) + .spec.ts (criar), main/features/agents/index.ts, ipc/AgentsIpcController.ts, bootstrap/buildAgents.ts, bootstrap/MainContainer.ts, shared/contracts/agents-ipc.ts, preload/index.ts (editar)
Depende de: T2

Subtarefas
- [x] T3.1 Repositório
      Arquivo: packages/desktop-shell/src/main/features/agents/infrastructure/JsonFileAgentBoardRepository.ts
      Código:
      ```ts
      import fs from 'node:fs/promises';
      import path from 'node:path';
      import { z } from 'zod';
      import { type AgentBoardRepository } from '@bento/core-domain';
      import { isFileNotFound } from '../../../shared/fsErrors';
      import { writeJsonAtomically } from '../../../shared/jsonFile';

      const WORKSPACE_ID = /^[A-Za-z0-9_-]{1,128}$/;

      /** O mínimo de uma cena do Excalidraw; o resto (elementos, imagens) é dele. */
      const sceneSchema = z.object({ type: z.literal('excalidraw'), elements: z.array(z.unknown()) }).passthrough();

      /** Um `<workspaceId>.excalidraw` por workspace (0600, pasta 0700); abre também no excalidraw.com. */
      export class JsonFileAgentBoardRepository implements AgentBoardRepository {
        public constructor(private readonly directory: string) {}

        public async load(workspaceId: string): Promise<string | null> {
          const file = this.fileFor(workspaceId);
          try {
            const raw = await fs.readFile(file, 'utf-8');
            sceneSchema.parse(JSON.parse(raw));
            return raw;
          } catch (error: unknown) {
            if (isFileNotFound(error)) {
              return null;
            }
            // Sem ecoar o conteúdo: a mensagem do JSON.parse traz um pedaço do arquivo.
            throw new Error(`Quadro de agentes corrompido ou com formato inválido em "${file}".`);
          }
        }

        public async save(workspaceId: string, scene: string): Promise<void> {
          const file = this.fileFor(workspaceId);
          const parsed = sceneSchema.safeParse(safeJson(scene));
          if (!parsed.success) {
            throw new Error('Quadro de agentes com formato inválido; nada foi gravado.');
          }
          await writeJsonAtomically(file, parsed.data);
        }

        private fileFor(workspaceId: string): string {
          if (!WORKSPACE_ID.test(workspaceId)) {
            throw new Error('Id de workspace inválido para o quadro de agentes.');
          }
          return path.join(this.directory, `${workspaceId}.excalidraw`);
        }
      }

      function safeJson(text: string): unknown {
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      }
      ```
- [x] T3.2 Teste do repositório
      Arquivo: .../infrastructure/JsonFileAgentBoardRepository.spec.ts
      Código:
      ```ts
      import fs from 'node:fs';
      import os from 'node:os';
      import path from 'node:path';
      import { afterEach, describe, expect, it } from 'vitest';
      import { JsonFileAgentBoardRepository } from './JsonFileAgentBoardRepository';

      const roots: string[] = [];
      const scene = (label: string) => JSON.stringify({ type: 'excalidraw', version: 2, elements: [{ id: label }], files: {} });

      function makeRepo() {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-boards-'));
        roots.push(root);
        const dir = path.join(root, 'bento', 'agent-boards');
        return { repo: new JsonFileAgentBoardRepository(dir), dir };
      }

      afterEach(() => {
        roots.splice(0).forEach((root) => fs.rmSync(root, { recursive: true, force: true }));
      });

      describe('JsonFileAgentBoardRepository', () => {
        it('sem arquivo: null', async () => {
          expect(await makeRepo().repo.load('w1')).toBeNull();
        });

        it('grava um .excalidraw por workspace, 0600 em pasta 0700, sem misturar', async () => {
          const { repo, dir } = makeRepo();
          await repo.save('w1', scene('a'));
          await repo.save('w2', scene('b'));
          expect(JSON.parse((await repo.load('w1')) ?? '')).toMatchObject({ elements: [{ id: 'a' }] });
          expect(JSON.parse((await repo.load('w2')) ?? '')).toMatchObject({ elements: [{ id: 'b' }] });
          expect(fs.statSync(path.join(dir, 'w1.excalidraw')).mode & 0o777).toBe(0o600);
          expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
        });

        it('id que tenta sair da pasta é recusado', async () => {
          const { repo } = makeRepo();
          await expect(repo.save('../fora', scene('x'))).rejects.toThrow('Id de workspace inválido');
          await expect(repo.load('a/b')).rejects.toThrow('Id de workspace inválido');
        });

        it('cena inválida não é gravada', async () => {
          const { repo, dir } = makeRepo();
          await expect(repo.save('w1', '{"type":"outra"}')).rejects.toThrow('nada foi gravado');
          await expect(repo.save('w1', '{ quebrado')).rejects.toThrow('nada foi gravado');
          expect(fs.existsSync(path.join(dir, 'w1.excalidraw'))).toBe(false);
        });

        it('arquivo corrompido: avisa sem ecoar o conteúdo', async () => {
          const { repo, dir } = makeRepo();
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, 'w1.excalidraw'), '{ segredo-quebrado');
          const error = await repo.load('w1').catch((caught: unknown) => caught);
          expect(error).toBeInstanceOf(Error);
          expect((error as Error).message).toContain('Quadro de agentes corrompido');
          expect((error as Error).message).not.toContain('segredo');
        });
      });
      ```
- [x] T3.3 Exportar no índice do main
      Arquivo: packages/desktop-shell/src/main/features/agents/index.ts
      Código: `export { JsonFileAgentBoardRepository } from './infrastructure/JsonFileAgentBoardRepository';`
- [x] T3.4 Contrato
      Arquivo: packages/desktop-shell/src/shared/contracts/agents-ipc.ts
      Código:
      ```ts
      export const AGENTS_IPC_CHANNELS = {
        LIST: 'bento:agents:list',
        LOAD_BOARD: 'bento:agents:board:load',
        SAVE_BOARD: 'bento:agents:board:save'
      } as const;

      export interface AgentsBridgeApi {
        list(): Promise<IpcResponse<AgentsOverviewDto>>;
        /** Quadro (cena do Excalidraw serializada) do workspace; null se ainda não existe. */
        loadBoard(workspaceId: string): Promise<IpcResponse<string | null>>;
        saveBoard(workspaceId: string, scene: string): Promise<IpcResponse<null>>;
      }
      ```
- [x] T3.5 IPC (LIST fica como está)
      Arquivo: .../ipc/AgentsIpcController.ts
      Código:
      ```ts
      import { ipcMain } from 'electron';
      import { z } from 'zod';
      import {
        type ListAgentsOverviewUseCase,
        type LoadAgentBoardUseCase,
        type SaveAgentBoardUseCase
      } from '@bento/core-domain';
      import { respond } from '../../../shared/ipcRespond';
      import { AGENTS_IPC_CHANNELS } from '../../../../shared/contracts/agents-ipc';

      /** Imagens coladas vão dentro da cena; acima disso o quadro não é gravado. */
      const MAX_SCENE_CHARS = 50_000_000;
      const workspaceId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
      const loadSchema = z.object({ workspaceId }).strict();
      const saveSchema = z.object({ workspaceId, scene: z.string().max(MAX_SCENE_CHARS) }).strict();

      export interface AgentBoardUseCases {
        readonly load: LoadAgentBoardUseCase;
        readonly save: SaveAgentBoardUseCase;
      }

      export class AgentsIpcController {
        public constructor(
          private readonly listAgents: ListAgentsOverviewUseCase,
          private readonly boards: AgentBoardUseCases
        ) {}

        public register(): void {
          ipcMain.handle(AGENTS_IPC_CHANNELS.LIST, async () => { ...igual a hoje... });
          ipcMain.handle(AGENTS_IPC_CHANNELS.LOAD_BOARD, (_event, payload: unknown) =>
            respond(() => this.boards.load.execute(loadSchema.parse(payload).workspaceId), 'Erro ao abrir o quadro de agentes.')
          );
          ipcMain.handle(AGENTS_IPC_CHANNELS.SAVE_BOARD, (_event, payload: unknown) =>
            respond(async () => {
              const input = saveSchema.parse(payload);
              await this.boards.save.execute(input.workspaceId, input.scene);
              return null;
            }, 'Erro ao salvar o quadro de agentes.')
          );
        }
      }
      ```
- [x] T3.6 Montagem
      Arquivo: .../bootstrap/buildAgents.ts
      Código:
      ```ts
      import { ListAgentsOverviewUseCase, LoadAgentBoardUseCase, SaveAgentBoardUseCase, type TaskTabRepository, type WorkspaceRepository } from '@bento/core-domain';
      import { AgentsIpcController, JsonFileAgentBoardRepository, TmuxAgentProbe } from '../features/agents';

      export interface AgentsWiringDeps {
        readonly workspaceRepo: WorkspaceRepository;
        readonly taskTabRepo: TaskTabRepository;
        readonly tmuxSocketPath: string;
        /** Pasta dos quadros (um `.excalidraw` por workspace). */
        readonly agentBoardsDir: string;
      }

      /** Central de Agentes: sessões do Claude CLI por workspace (estado real do tmux) e o quadro de cada workspace. */
      export function buildAgents(deps: AgentsWiringDeps): AgentsIpcController {
        const boards = new JsonFileAgentBoardRepository(deps.agentBoardsDir);
        return new AgentsIpcController(
          new ListAgentsOverviewUseCase(deps.workspaceRepo, deps.taskTabRepo, new TmuxAgentProbe(deps.tmuxSocketPath)),
          { load: new LoadAgentBoardUseCase(deps.workspaceRepo, boards), save: new SaveAgentBoardUseCase(deps.workspaceRepo, boards) }
        );
      }
      ```
      Arquivo: .../bootstrap/MainContainer.ts:114
      Código:
      ```ts
      this.agentsIpcController = buildAgents({
        workspaceRepo,
        taskTabRepo,
        tmuxSocketPath,
        agentBoardsDir: resolveEnvOrConfigFile('BENTO_AGENT_BOARDS_DIR', 'agent-boards')
      });
      ```
- [x] T3.7 Preload
      Arquivo: packages/desktop-shell/src/preload/index.ts:177
      Código:
      ```ts
      agents: {
        list: () => ipcRenderer.invoke(AGENTS_IPC_CHANNELS.LIST),
        loadBoard: (workspaceId) => ipcRenderer.invoke(AGENTS_IPC_CHANNELS.LOAD_BOARD, { workspaceId }),
        saveBoard: (workspaceId, scene) => ipcRenderer.invoke(AGENTS_IPC_CHANNELS.SAVE_BOARD, { workspaceId, scene })
      },
      ```

Critérios de aceite
- [x] spec do repositório verde (isolamento, 0600/0700, path traversal, inválido, corrompido)
- [x] FF-07, FF-09, FF-13, FF-20, FF-23 verdes
- [x] canal LIST inalterado

Verificação da tarefa: `yarn typecheck && yarn vitest run packages/desktop-shell/src/main/features/agents tests/fitness`

### T4 - Criar a lógica pura do quadro (filtro, cartões, ligações, mescla)
Objetivo: tudo que decide o desenho fica testável sem DOM.
Regras: C6, C7, C13, C16
Arquivos: renderer/features/agents/board/agentBoardScene.ts (criar) + agentBoardScene.spec.ts (criar)
Depende de: T1

Subtarefas
- [x] T4.1 Módulo puro (cartão 240×76, grade por projeto; cores: verde `#34d399` = emerald-400 que a Central já usa, cinza `#71717a` = zinc-500, fundo `#1b1d23` da paleta, ligação `#a1a1aa` = zinc-400, texto `#e4e4e7` = zinc-200)
      Arquivo: packages/desktop-shell/src/renderer/features/agents/board/agentBoardScene.ts
      Código: ver o arquivo (funções `currentWorkspaceAgents`, `boardKey`, `planAgentBoard`, `toSkeletons`, `mergeBoardElements`, `agentTargetOf`, `isAgentLink`). Escrito na execução exatamente com estas regras:
      - `currentWorkspaceAgents(overview, id)` = `overview.workspaces.find(w => w.workspaceId === id) ?? null`.
      - `boardKey(ws)` = JSON de `[projectId, projectName, [tabId, tabIndex, tabTitle, title, branchName, isRootTab, status]]` (sem `lastActivityAt`).
      - `planAgentBoard(ws, existentes)`: por projeto (linha = índice do projeto), mostra agente `active` ou que já tem cartão não apagado; posição/tamanho do cartão existente; senão slot `x = coluna*(240+60)`, `y = linha*(76+70)`; ligações entre cartões consecutivos do mesmo projeto, id `bento-agent-link-<a>-<b>`.
      - texto: `título (34)` / `Aba N · título da aba (20) · Ativo|Encerrado` / `projeto · branch|raiz`.
      - `toSkeletons(plan)`: retângulo com `id = bento-agent-<tabId>`, `link = bento-agente://<tabId>`, `customData.bentoAgent = {projectId, tabId}`, `roughness 0`, `strokeWidth 1`, cantos arredondados, label alinhado à esquerda; seta com `start/end` presos aos cartões.
      - `mergeBoardElements(existentes, gerados)`: mantém tudo que não é do Bento (inclusive apagados, para o desfazer), troca os do Bento pelos gerados e devolve aos cartões as ligações que a pessoa prendeu neles (`boundElements` de ids da pessoa).
      - `agentTargetOf(el, wsId)`: lê `customData.bentoAgent` e devolve `{workspaceId, projectId, tabId}` ou null.
- [x] T4.2 Testes: filtro por workspace nunca devolve outro; só ativos ganham cartão novo; posição preservada; encerrado com cartão fica "Encerrado"; aba fechada some; ligações só dentro do projeto; mescla preserva elementos/ligações da pessoa e troca os do Bento; `boardKey` ignora "há X"; `agentTargetOf` com e sem dados.

Critérios de aceite
- [x] `yarn vitest run packages/desktop-shell/src/renderer/features/agents` verde
- [x] nenhum import de runtime do Excalidraw no módulo (só `import type`)

Verificação da tarefa: `yarn vitest run packages/desktop-shell/src/renderer/features/agents`

### T5 - Criar hooks (biblioteca, arquivo, sincronização)
Objetivo: carregar o Excalidraw sob demanda, ler/salvar o quadro do workspace e manter os cartões em dia.
Regras: C2, C6, C8, C17, C18
Arquivos: renderer/features/agents/hooks/useExcalidrawLib.ts, useAgentBoardStore.ts, useAgentBoardSync.ts (criar)
Depende de: T3, T4

Subtarefas
- [x] T5.1 `useExcalidrawLib`: `import('@excalidraw/excalidraw')` uma vez (promessa no módulo), devolve `{ lib, error }`.
- [x] T5.2 `useAgentBoardStore(workspaceId)`: carrega com `window.bentoApi.agents.loadBoard`, estado `loading|ready|error`; `scheduleSave(serialize)` guarda a função e grava 800 ms depois; ao desmontar ou trocar de workspace grava o pendente no workspace capturado (nunca no outro); `saveError`.
- [x] T5.3 `useAgentBoardSync(lib, api, workspace)`: quando `boardKey` muda (ou a API fica pronta), `planAgentBoard` → `convertToExcalidrawElements(toSkeletons, { regenerateIds: false })` → `mergeBoardElements` → `api.updateScene({ elements, captureUpdate: NEVER })`; na primeira sincronização de quadro novo, `scrollToContent`.

Critérios de aceite
- [x] typecheck e lint verdes; único `eslint-disable` permitido (exhaustive-deps)
- [x] gravação sempre com o `workspaceId` em que a mudança foi feita

Verificação da tarefa: `yarn typecheck && yarn lint`

### T6 - Criar a visão Quadro e o botão de alternar na Central
Objetivo: alternar Lista/Quadro dentro do shell, quadro só do workspace aberto.
Regras: C2, C3, C6, C13, C14
Arquivos: renderer/features/agents/components/AgentsViewToggle.tsx, AgentBoardView.tsx, AgentBoardCanvas.tsx (criar); AgentsCenterModal.tsx, task-tabs/components/ShellModals.tsx (editar)
Depende de: T5

Subtarefas
- [x] T6.1 `AgentsViewToggle`: dois botões de texto "Lista" / "Quadro", `h-6 rounded-md px-2`, ativo `bg-white/[0.09] text-zinc-100`, `aria-pressed`.
- [x] T6.2 `AgentBoardView({ workspaceId, overview, onSelect })`: junta lib + arquivo; erro em `text-rose-300`, carregando "Abrindo quadro…"; renderiza `AgentBoardCanvas`.
- [x] T6.3 `AgentBoardCanvas`: `<Excalidraw theme="dark" langCode="pt-BR" initialData excalidrawAPI onChange onLinkOpen>`; `onChange` só agenda gravação quando `hashElementsVersion` ou o número de imagens muda; `onLinkOpen` com link `bento-agente://` sempre faz `preventDefault` e chama `onSelect(agentTargetOf(...))`.
- [x] T6.4 `AgentsCenterModal`: prop opcional `currentWorkspace?: Pick<WorkspaceDto, 'id' | 'name'>`; estado `view`; toggle no cabeçalho só com `currentWorkspace`; no Quadro o texto de contexto vira o nome do workspace e o corpo vira `<AgentBoardView key={id} …/>`; Esc só fecha na Lista; clique fora só fecha quando o clique é no fundo (`target === currentTarget`).
- [x] T6.5 `ShellModals.tsx:46`: `<AgentsCenterModal currentWorkspace={workspace} … />`.

Critérios de aceite
- [x] Tela inicial: Central sem toggle (sem `currentWorkspace`), igual a hoje
- [x] Shell: toggle aparece; Quadro usa só `currentWorkspace.id` (filtro testado em T4)
- [x] Trocar de workspace remonta o quadro (`key`) e carrega o arquivo dele
- [x] FF-01 (R3), FF-15, FF-18, FF-22 verdes

Verificação da tarefa: `yarn check:all`

### T7 - Fitness da regra nova e docs
Objetivo: R35 "Excalidraw só por import dinâmico" garantida por FF-24; docs da Central atualizadas.
Regras: C18
Arquivos: tests/fitness/lazy-heavy-deps.fitness.spec.ts (criar), docs/constitution.md, docs/central-de-agentes.md (editar)
Depende de: T6

Subtarefas
- [x] T7.1 Fitness
      ```ts
      import { describe, expect, it } from 'vitest';
      import { productionSources } from './fitness-sources';

      /** Import estático de valor (não `import type`) de um pacote. */
      const STATIC_IMPORT = /^import\s+(?!type\b)[^'"]*?['"](@excalidraw\/excalidraw[^'"]*)['"]/gm;

      describe('FF-24: Excalidraw só carrega quando o quadro abre', () => {
        it('@excalidraw/excalidraw só entra por import() dinâmico (estático só para tipos e CSS)', () => {
          const violations = productionSources().flatMap((file) =>
            [...file.content.matchAll(STATIC_IMPORT)]
              .map((match) => match[1] ?? '')
              .filter((spec) => !spec.endsWith('.css'))
              .map((spec) => `${file.rel} importa ${spec} de forma estática`)
          );
          expect(violations).toEqual([]);
        });
      });
      ```
- [x] T7.2 constitution: `- R35 bibliotecas pesadas do renderer (Excalidraw) só por import() dinâmico, para não pesar a abertura do app. → FF-24`
- [x] T7.3 central-de-agentes.md: seção "Quadro (Excalidraw)".

Critérios de aceite
- [x] FF-24 verde; colocar um import estático de propósito faz ele falhar (teste manual rápido e desfeito)

Verificação da tarefa: `yarn test:fitness`

### Rastreio pedido → tarefas
- Nova visualização alternável a partir da atual → T6 (toggle), T1 (lib)
- Excalidraw oficial → T1, T5.1, T6.3
- Só o workspace aberto, nunca misturar → T4 (`currentWorkspaceAgents`, testes), T6.4 (`key`), T2/T3 (arquivo por id)
- Reutilizar sessões/identificação/estados/navegação sem duplicar → usa `useAgentsOverview` e `onSelect` existentes (T6), nenhum use case novo de listagem
- Cartões em fluxograma com título, aba, status, origem → T4 (texto, ligações)
- Clique leva ao workspace e à aba → T6.3 (`onLinkOpen` → `onSelect`)
- Recursos nativos do Excalidraw (formas, textos, imagens) → T6.3 (componente completo), `serializeAsJSON('local')` mantém imagens
- Persistência isolada por workspace e recuperação ao alternar → T2, T3, T5.2, T6.4
- Preservar posição arranjada mesmo com atualizações → T4 (`planAgentBoard` + `mergeBoardElements`), T5.3
- Regra checável vira fitness → T7

## Fase 7 — Execução

Tudo de T1 a T7 aplicado. Onde o código real pediu outra coisa (plano atualizado acima):
- T1: o `yarn workspace … add` apagou do `node_modules` pacotes que já estavam no lockfile, como o `vitest`. Rodei `yarn install --frozen-lockfile` e voltou tudo. O lockfile ficou só com o Excalidraw e as dependências dele.
- T3.6: o `MainContainer` passou do limite de 60 linhas no construtor (FF-16). O `buildAgents` passou a resolver a pasta sozinho (`resolveEnvOrConfigFile('BENTO_AGENT_BOARDS_DIR', 'agent-boards')`), e o `MainContainer` ficou como estava.
- T4: o módulo puro foi para `features/agents/board/`, porque hooks e componentes usam ele.
- T5.3/T6.3: a sincronização espera o Excalidraw terminar de carregar a cena inicial (`appState.isLoading === false` no primeiro `onChange`). Sem isso, a cena salva poderia apagar os cartões recém-desenhados.
- T6: o quadro foi dividido em `AgentBoardView` (carregamento e erros) e `AgentBoardCanvas` (Excalidraw), para respeitar o limite de tamanho dos componentes.
- R26: outra sessão mexeu em `ShellModals`, `AgentsCenterModal`, `useShellOverlays` e `ProjectIdeShellPage` entre 19:51 e 19:59, e às 20:03 estava no markdown do Theia. Reli cada arquivo antes de editar e não desfiz nada dela.

## Fase 8 — Validação

Passada 1 (mecânica)
- `yarn typecheck`: 0 erros. `yarn lint`: 0.
- `yarn test:unit`: 180 ok, 1 falha antiga. `BrowserPreview.integration.spec.ts` acusa "porta 41240 já está em uso": é um Chromium de teste órfão (`/tmp/bento-browser-8Lp7gz/tab5`, pai systemd) que começou às 19:59, antes desta sessão. Não é meu e não matei.
- `yarn test:fitness`: 33 ok, 1 falha antiga. FF-16 "arquivo não cresce" aponta `ProjectIdeShellPage.tsx 231`, arquivo que a outra sessão editou às 19:59. Não toquei nele. O FF-24 novo passa, e um import estático de propósito fez ele falhar (o import foi desfeito).
- `yarn build`: ok. O Excalidraw ficou num chunk carregado só ao abrir o quadro (`percentages-*.js`, 1,7 MB). O chunk de entrada só referencia esse chunk via `import()`. O CSS dele só tem seletores com escopo e variáveis em `:root`.
- `yarn build:ide`: não precisa, o Theia não foi tocado.

Passada 2 (requisitos)
- Alternável a partir da atual: toggle Lista/Quadro no cabeçalho, só com `currentWorkspace` (`AgentsCenterModal.tsx`, `ShellModals.tsx`). A tela inicial fica igual. ok por leitura e typecheck.
- Só o workspace aberto: `currentWorkspaceAgents` (teste "pega só o workspace aberto e nunca outro"), `key={board.id}`, arquivo por id (testes do repositório e dos use cases). ok.
- Reutilização: usa o mesmo `useAgentsOverview` e o mesmo `onSelect` → `useAgentsCenter`. Nenhum use case de listagem novo; LIST inalterado. ok.
- Cartão com título, aba, status e origem, ligado em fluxo: teste do texto e das ligações. ok.
- Clique leva à aba: `onLinkOpen` → `agentTargetOf` → `onSelect` (teste do alvo). Não verificado na tela (R23).
- Recursos nativos do Excalidraw: componente completo; `serializeAsJSON('local')` mantém imagens. Não verificado na tela.
- Persistência por workspace e posição preservada: testes de `planAgentBoard` e `mergeBoardElements`, repositório 0600/0700. ok.
- Casos de borda: workspace inexistente, id com `../`, cena inválida, arquivo corrompido (não ecoa conteúdo e bloqueia a gravação por cima), cartão apagado pela pessoa, aba fechada. ok por teste.

Passada 3 (constitution e revisão)
- C1–C18 conferidas no diff: core sem fs/zod; `.tsx` sem `bentoApi`; IPC com zod e `respond`; 0600/0700; sem `any`; único `eslint-disable` é o permitido; cores da paleta (as hex do quadro são as mesmas do Tailwind que a Central já usa, num `.ts`); textos em português com maiúscula; sem log de conteúdo; sem segredo.
- Sem código morto nem órfão (FF-19 verde). Nomes seguem o FF-22.
- Nenhuma correção precisou ser feita depois da passada 1, então a validação não precisou recomeçar.

Não verificado
- Comportamento na tela: abrir o quadro, ver os cartões, clicar no ↗, colar imagem, alternar workspace. Sem janela (R23); falta o ok da Heloysa.

Sugestões (fora do escopo)
- Embutir as fontes do Excalidraw (copiar `dist/prod/fonts` e definir `window.EXCALIDRAW_ASSET_PATH`) para não depender do CDN.
- Apagar `agent-boards/<id>.excalidraw` quando o workspace for removido.
- Teste e2e do quadro (Playwright), quando ela liberar janela.

---

# Rodada 2 — ajuste de rumo da Heloysa

Pedido
1. O quadro sai do modal e vira uma página que ocupa a IDE inteira. Na primeira tela, cada cartão de workspace ganha um botão que abre o quadro daquele workspace. O modal volta a ser só a lista.
2. Os cartões deixam de ser retângulos nativos desenhados (texto, seta, ↗). O Excalidraw fica livre.
3. Os agentes aparecem com o visual da lista da Central (ponto, título, "aba N · branch", "há X").

Mantém: escopo por workspace, `agents.list()`/polling/navegação existentes, posição manual preservada, persistência por workspace (core, main, IPC e preload da rodada 1 sem mudança).

Pesquisa (fatos)
- Rotas da IDE: o `App` escolhe a página pelo estado (`activeSession` → shell; senão, lista de workspaces) (`renderer/App.tsx:38-66`). É o mecanismo de "abas/rotas" a reaproveitar; as abas do tmux (`RoundedTmuxTabBar`) são worktrees e não servem para uma página.
- As views do Theia são nativas e ficam por cima do renderer. Quem sai do shell precisa chamar `taskTabs.hideViews()`/`setRightInset(0)` (`ProjectIdeShellPage.tsx:53-57`). Ao montar de novo, o shell reativa a aba preferida (`useTaskTabsController.ts:90-123`).
- `ProjectIdeShellPage.tsx` e `WorkspacesOverviewPage.tsx` não podem crescer (baseline FF-16; o primeiro já falha por uma edição de outra sessão às 19:59). Os botões entram sem tocar nesses dois.
- Excalidraw 0.18: `renderEmbeddable(element, appState)` desenha React dentro de um `embeddable` validado (`dist/dev/index.js:29598-29801`). `validateEmbeddable` em forma de função libera o nosso link (`chunk-4FTI6OG3.js:17284`). O conteúdo fica com `pointer-events` desligado até a pessoa "ativar" o elemento, então clique e arrasto vão para o canvas. `onPointerUp(activeTool, pointerDownState)` traz `hit.element`, `drag.hasOccurred` e `resize.isResizing` (`types.d.ts:549-600`). Um `embeddable` parcial é completado por `restoreElements`.

Decisões
- D5 Página: nova rota no `App` (`useAgentBoardRoute`). Ela é aberta por contexto (`AgentBoardRouteContext`/`useOpenAgentBoard`), assim o `WorkspaceCard` e a barra da IDE (`ClaudePanelActions` → `AgentBoardButton`) chamam sem passar props pelas páginas grandes. Sem workspace explícito, usa o da IDE aberta. Antes de mostrar a página, esconde as views do Theia.
- D6 Primeira tela: botão **Quadro** no cartão de cada workspace (pedido dela), que abre filtrado e salvo por aquele `workspaceId`.
- D7 Cartão: elemento `embeddable` do Excalidraw (id `bento-agent-<tabId>`, link `bento-agente://<tabId>`, sem borda nem fundo). O `renderEmbeddable` desenha o próprio `AgentNode` da lista com dados ao vivo. O Excalidraw cuida de arrastar, zoom, camadas e posição salva; o visual não é reescrito.
- D8 Clique: `onPointerUp` com a ferramenta de seleção, sem arrasto e sem redimensionar, num cartão → `onSelect` → navegação existente. Arrastar só move. Se o cartão já estiver "ativado", o botão do `AgentNode` também navega.
- D9 Sincronização: só acrescenta (agente ativo sem cartão; nome do projeto em texto acima da linha) e só tira (aba ou projeto que sumiu). Não regenera nada, então posição, tamanho, camadas e ligações da pessoa ficam. Cartão apagado pela pessoa continua apagado.
- D10 Encerrado: o `AgentNode` ganhou ponto cinza quando `status !== 'active'`. Na lista nada muda, porque ela só mostra ativos.

Tarefas (executadas)
- [x] R2.1 Desfazer o toggle do modal: `AgentsCenterModal.tsx` e `ShellModals.tsx` voltaram ao texto de antes; `AgentsViewToggle.tsx` foi apagado.
- [x] R2.2 Reescrever `board/agentBoardScene.ts` (`planAgentBoard` → `{cards, labels, removeIds}`, `mergeBoardElements`, `agentOfCard`) e o spec (9 testes).
- [x] R2.3 `useAgentBoardSync`: `restoreElements` para os cartões, `convertToExcalidrawElements` para os rótulos, `updateScene` com `CaptureUpdateAction.NEVER`.
- [x] R2.4 `AgentBoardCanvas`: `renderEmbeddable` com o `AgentNode`, `validateEmbeddable`, `onPointerUp`, relógio de 2 s para o "há X"; `.bento-agent-card` em `styles.css` devolve a fonte do app dentro do Excalidraw.
- [x] R2.5 `AgentBoardPage` (cabeçalho tmux arrastável, ← Voltar, controles da janela) e `useAgentBoardRoute`/contexto; `App.tsx` com a terceira rota.
- [x] R2.6 Botões: `WorkspaceCard` (Quadro por workspace) e `AgentBoardButton` em `ClaudePanelActions`.
- [x] R2.7 Docs: `docs/central-de-agentes.md`.

Rastreio
- Página inteira, fora do modal → R2.1, R2.5. Botão por workspace na primeira tela → R2.6. Entrada dentro da IDE → R2.6.
- Excalidraw livre, sem cartões desenhados → R2.2–R2.4.
- Visual da lista → R2.4 (`AgentNode` reaproveitado).
- Workspace isolado → `currentWorkspaceAgents` (teste), `key={workspace.id}`, arquivo por id (rodada 1).
- Posição manual preservada → D9 (testes "não é recriado", "mescla mantém").
- Clique navega sem atrapalhar arrastar → D8.

Validação rodada 2
- Passada 1: `yarn typecheck` 0; `yarn lint` 0; unit 180/181; fitness 33/34; `yarn build` ok, com o Excalidraw fora do chunk de entrada (FF-24 verde). As duas falhas são as mesmas de antes e não são desta mudança:
  - `BrowserPreview.integration.spec.ts`: a porta 41240 está presa pelo Chromium de teste órfão pid 2978591 (`/tmp/bento-browser-8Lp7gz/tab5`, iniciado às 19:59 por outra rodada).
  - FF-16: `ProjectIdeShellPage.tsx 231`, editado às 19:59 por outra sessão; não foi tocado aqui.
- Passada 2: modal igual ao original (arquivo reescrito com o texto de antes). Escopo, acréscimo e remoção de cartões e mescla cobertos por teste. Clique e arrasto, render do cartão dentro do embeddable e volta para a IDE: só por leitura do código do Excalidraw e do shell, sem tela (R23).
- Passada 3: R3 (nenhum `.tsx` usa `bentoApi`; a rota está em hook), R4 (`workspaces` e `task-tabs` importam pelo `index.ts` de `agents`), R8/R27, R10 (só o `eslint-disable` permitido), R21/R29 (cabeçalho tmux, fonte do app, cores da paleta), R22, R35. Páginas grandes não foram tocadas. Um cast `as unknown as ExcalidrawElement[]` está comentado: elemento parcial completado pelo `restoreElements`.

Não verificado (precisa de tela)
- O `AgentNode` dentro do `embeddable`: tamanho 208×48, fonte e se o tema escuro do Excalidraw não altera as cores.
- Clique abrindo a aba sem atrapalhar o arrasto; dica "clique para interagir" do Excalidraw se o cartão já estiver selecionado.
- Voltar do quadro para a IDE reabrindo a view do Theia.

# Rodada 3 — worktree ao fechar, aba que não aparecia, visual antigo

## Fase 1 — Pedido
1. Verificar se fechar a aba apaga worktree e branch: fechar aba, fechar o app com abas abertas, fechar/excluir workspace, falha no meio (worktree suja). Corrigir o mínimo, sem perder trabalho não commitado sem aviso, com teste.
2. A aba "Aba 3" (`bento/aba-3-34590e`) não apareceu no quadro. Toda aba tem que aparecer. Cartão novo entra na linha do projeto, logo à direita do último cartão, mesmo y, espaçamento constante. O que ela arrumou nunca é reposicionado. Sem linha do projeto, cria uma abaixo das existentes.
3. O quadro dela ainda mostra os retângulos v1 (letra de mão, texto "Mudança em arquivo .ts / Aba 1 · Aba 1 · Ativo / boss2.0 · raiz", ↗ azul). Quer o cartão da lista. Migrar os cartões antigos mantendo x/y. Rótulo do projeto na fonte e cor da lista.

## Fase 2 — Pesquisa (arquivo:linha)
Worktree:
- Fechar aba: `CloseTaskTabUseCase.ts:42-51` checa `hasUncommittedChanges` sem `force` e devolve `DirtyWorktreeOnCloseError`. Depois `:53` mata o tmux, `:55` chama `worktreeGateway.remove` (só aba não raiz) e `:61` apaga do `tabs.json`.
- `GitCliWorktreeAdapter.ts:114-136`: `git worktree remove --force` e `branch -D` (`:266-268`). `:118` ignora pasta fora de `~/.bento/worktrees`; `:121` sai cedo se a pasta não existe e aí a branch fica.
- UI: `useTaskTabsController.ts:181-190`: worktree suja abre `DirtyWorktreeConfirmModal`; só com `force=true` apaga.
- Fechar o app: `bootstrap/index.ts:100-106` → `MainContainer.shutdown()` (`:134-139`): views, MCP, navegador e Theia. Abas, tmux e worktrees ficam, de propósito: o app reabre as abas.
- Excluir workspace e remover projeto: `DeleteWorkspaceUseCase.ts:12` e `RemoveProjectFromWorkspaceUseCase.ts:21` só mexem no registro de workspaces. Abas no `tabs.json`, worktrees, branches e sessões tmux ficavam órfãs. Aqui está a falha.
- `hasUncommittedChanges` (`GitCliWorktreeAdapter.ts:101-110`): `git status --porcelain` conta arquivo novo; erro do git devolve `false`.

Quadro:
- `planAgentBoard` (versão da rodada 2) só criava cartão para `status === 'active'`. Aba nova com o Claude ainda não rodando é `inactive` e não ganhava cartão.
- A posição era uma grade fixa (linha = índice do projeto, y = 22). A linha dela está em y≈1316, então o cartão novo nascia longe, fora da tela. `serializeAsJSON('local')` não salva rolagem: cada abertura começava em 0,0.
- Cena salva dela (`~/.config/bento/agent-boards/9a4a8e5b-….excalidraw`):
  - retângulos v1 `bento-agent-21650def…` (312,1316) e `bento-agent-1e75cd80…` (612,1316), com textos presos de id aleatório;
  - texto nativo `bento-agent-project-6370aacc…` "boss2.0" (314,1236);
  - embeddable v2 `bento-agent-34590e81…` (903,1327).
  Como o id já existia, o plano nunca recriava: o v1 ficava para sempre.
- O canvas do Excalidraw desenha o ↗ em todo elemento com `link` (`renderLinkIcon`), e embeddable exige `link`. Com embeddable o ↗ não tem como sumir.
- O tema escuro aplica `invert(93%) hue-rotate(180deg)` no canvas: preenchimento `#1b1d23` vira cinza claro.
- `out/` era o build da rodada 2. Ele já tinha o embeddable, o que bate com a cena: a Aba 3 está salva como embeddable.

## Fase 3 — Causa
- Worktree: fechar aba já apaga worktree e branch e respeita worktree suja. Excluir workspace e remover projeto não fechavam as abas: worktree, branch e tmux ficavam órfãos.
- Aba que não aparecia: filtro `active` mais grade fixa longe da linha dela.
- Visual antigo: sem migração (o id antigo bloqueava a recriação), e o embeddable traz o ↗.

## Fase 4 — Regras
R20 (worktree suja só com `force`), R13 (IPC com zod; sem canal novo), R3/R4 (renderer só pelo `index.ts`), R10, R21/R29 (fonte e cores do app), R35/FF-24 (Excalidraw dinâmico), FF-16/17/19/20/23.

## Fase 5 — Estratégia
- Worktree: um caso de uso no core, `ReleaseProjectTabsUseCase`, que reaproveita o `CloseTaskTabUseCase`. Antes de excluir workspace ou remover projeto:
  - se alguma worktree do projeto estiver suja, não fecha nenhuma aba e devolve `DIRTY_TABS_BLOCK_REMOVAL`, com os nomes das abas;
  - senão fecha todas pelo caminho normal (tmux, `worktree remove`, `branch -D`; na aba raiz só o tmux).
  Fechar o app continua sem apagar: as abas voltam ao abrir.
- Quadro: sem embeddable. Cada cartão é um retângulo nativo invisível (id `bento-agent-<tabId>`, sem link, `customData.bentoCard = 3`). Ele dá a área de clique, de arrastar e de seleção. Um overlay HTML desenha o `AgentNode` por cima, acompanhando rolagem e zoom. O overlay fica acima do canvas estático e abaixo do interativo (as alças de seleção aparecem) e da UI do Excalidraw. O rótulo do projeto segue o mesmo esquema, com o nome em `text-zinc-500` na fonte do app.
- Migração: todo elemento `bento-agent-*` que não é da versão 3 sai, junto com os textos presos a ele e as setas `bento-agent-link-*`. O novo nasce no mesmo x/y; se o antigo estava apagado, o novo também fica apagado.
- Posição: à direita do cartão mais à direita do projeto, mesmo y, espaço de 16. Sem cartão visível, embaixo do rótulo; sem rótulo, numa linha nova 40 abaixo do elemento do Bento mais baixo.
- Toda aba ganha cartão, ativa ou não. Ao abrir, centraliza nos elementos (`scrollToContent`).

## Fase 6 — Tarefas
1. Core: `DirtyTabsBlockRemovalError`, `ReleaseProjectTabsUseCase` e export; 2 testes em `TaskTabUseCases.spec.ts`.
2. Main: `buildTaskTabs` devolve `{ ipc, projectTabs }`; `buildWorkspaces` recebe `projectTabs`; `WorkspaceIpcController` DELETE e REMOVE_PROJECT liberam as abas antes e param no erro.
3. Renderer: `agentBoardMigration.ts` (novo), `agentBoardScene.ts` (retângulo, posição por linha, overlay), `useAgentBoardSync` (sem filtro, `scrollToContent` sempre na primeira vez), `AgentBoardOverlay.tsx` (novo), `AgentBoardCanvas.tsx` (sem embeddable).
4. Testes: `agentBoardScene.spec.ts` (13) e `agentBoardMigration.spec.ts` (4).
5. Harness headless com a cena real dela; docs.

## Fase 7 — Execução
Feito como acima. Nenhuma página grande foi tocada, e o `MainContainer` não cresceu. A mensagem de erro aparece na primeira tela pelo `setError` que já existia.

## Fase 8 — Validação rodada 3
- Passada 1:
  - `yarn typecheck` 0 e `yarn lint` 0;
  - unit 190/191: a falha é a mesma de antes, porta 41240 presa pelo Chromium órfão pid 2978591;
  - fitness 33/34: a falha é a mesma de antes, FF-16 em `ProjectIdeShellPage.tsx 231`, de outra sessão;
  - `yarn build` ok, e o `out/` tem o código novo.
- Passada 2: harness headless (sem janela) com o `AgentBoardCanvas` real e a cópia da cena dela:
  - os 2 retângulos v1, o texto "boss2.0" e o embeddable viraram cartões da lista no mesmo x/y (312/612/903, 1316/1327);
  - duas abas novas `inactive` entraram em x 1127 e 1351, y 1327 (903+208+16, espaço constante);
  - clique na aba nova devolveu o alvo certo;
  - sem ↗, fonte Inter, ponto verde/cinza.
  O navegador do harness fechou: nenhum processo dele ficou.
- Passada 3: R20 respeitada (aba suja bloqueia tudo; nada é apagado). Setas e textos da pessoa não são tocados (teste "não toca no desenho dela").

Não verificado
- No Electron de verdade (sem janela, R23): só no harness, com Chromium headless.
- Excluir workspace/projeto com worktree de verdade: coberto com fakes no core; o adaptador git não mudou.

Riscos que ficam (não mudados)
- `branch -D` apaga commits que não foram para outra branch. Commit não é "não commitado", mas some do log (fica no reflog).
- Se a pasta da worktree já sumiu, `remove` sai cedo e a branch fica (`GitCliWorktreeAdapter.ts:121`).
- Erro do git em `git status` conta como limpo (`:109-110`).
