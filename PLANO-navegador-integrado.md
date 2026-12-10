# PLANO: Navegador integrado (Playwright ao vivo dentro da IDE, sem roubar foco)

Base: `docs/investigacao-navegador-playwright.md` (Alternativa 2). Status: executado (T0–T8.4); T8.5 (e2e com janela) não feito, depende do ok da usuária.
Legenda: fato com `arquivo:linha` / `[suposição]` = a T0 (prova de conceito) confirma ou derruba.

---

## Fase 1: Pedido

**Problema**: o MCP do Playwright abre um Chromium com janela própria, que pega o foco e atrapalha o uso do computador.
**Resultado esperado**: o mesmo MCP (todas as ferramentas: navegar, clicar, preencher, esperar, validar) age num navegador gerenciado pelo Bento, sem janela no sistema, e você assiste ao vivo num painel "Navegador" dentro da IDE, podendo iniciar e parar. O foco fica onde você estiver.
**Quem é afetado**: o Claude CLI de cada aba do Bento e você, como espectadora.

Fora do escopo
- Clicar ou digitar você mesma dentro do painel (encaminhar input). Fica como etapa 2.
- Gravação de vídeo/trace por execução.
- Os e2e do próprio Bento (`_electron.launch`), que continuam abrindo janela.
- Claude rodando fora do Bento (terminal comum): continua com o MCP do `~/.claude.json`.
- Mudar o `~/.claude.json` da usuária.

Decisões tomadas (padrão sensato, registradas)
- D1. Um Chromium por aba (isolamento total de cookies/armazenamento entre abas).
- D2. O navegador sobe junto com o Claude CLI da aba (o endpoint precisa existir quando o `--mcp-config` é escrito) e morre ao fechar a aba ou o app.
- D3. Porta de depuração fixa por aba: `39300 + portOffset` (o `portOffset` já é único por aba, `OpenTaskTabUseCase.ts:51`). Assim "parar → iniciar" volta na mesma porta e o MCP reencontra o navegador.
- D4. O servidor injetado se chama `bento-browser` (não `playwright`), para não colidir com o `playwright` do `~/.claude.json`. A orientação do `--append-system-prompt` diz ao Claude para preferir `bento-browser`.
- D5. Painel à direita, no mesmo esquema do chat (espaço reservado com `setRightInset`), estilo status line (igual Code Review/Agentes).
- D6. Liga/desliga por flag `BROWSER_PREVIEW_ENABLED` (reversão em uma linha).

Portão: ok.

---

## Fase 2: Pesquisa

Fluxo atual (fatos)
- Claude CLI da aba: `ClaudeTerminalLauncher.prepare` chama `prepareMcpConfig(tabId)` e passa `--mcp-config <arquivo> --append-system-prompt <IDE_GUIDANCE>` (`main/features/task-tabs/infrastructure/ClaudeTerminalLauncher.ts:65-68`). `IDE_GUIDANCE` em `:49-54`.
- O arquivo de config é escrito por `IdeMcpRuntime.writeConfigForTab` (`main/features/ide-mcp/infrastructure/IdeMcpRuntime.ts:31-45`), hoje só com `bento-ide` (http).
- Wiring: `buildClaudeTerminal` (`main/bootstrap/buildClaudeTerminal.ts:21-41`) liga launcher + MCP; chamado em `MainContainer.ts:153-161`.
- Fechar aba: `TaskTabIpcController` canal CLOSE → `closeTaskTab.execute` → `viewPool.remove` (`main/features/task-tabs/ipc/TaskTabIpcController.ts:146-155`).
- Encerrar app: `MainContainer.shutdown` (`MainContainer.ts:260-264`), chamado no `before-quit` (`main/bootstrap/index.ts:100`).
- Espaço à direita do Theia: `resolveRightInset(chatOpen, terminalMode, widthPx)` e `useClaudePanelLayout` (`renderer/features/task-tabs/hooks/useClaudePanelLayout.ts:22-37`); o main aplica em `LruWebContentsViewPool.setRightInset` (`:96`).
- Botões da barra: `ClaudePanelActions.tsx` (Agents, Terminal, CLI).
- Eventos main → renderer: padrão `ipcRenderer.on` + `removeListener` no preload (`preload/index.ts:88-90`, `:152-154`).
- MCP do Playwright hoje: `~/.claude.json`, `npx -y @playwright/mcp@latest --browser chromium` (versões 0.0.83/0.0.86 no cache) e suporta `--cdp-endpoint`, `--headless`, `--isolated` (flags achadas no pacote).
- Chromium disponível: `~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome` (e builds 1217/1243/1248).
- Runtime: Electron 35.7.5 (Node 22, que tem `WebSocket` e `fetch` globais `[suposição: dentro do main do Electron; T0.4 confere]`). Sem dependência nova de WebSocket.

Equivalentes a imitar
- Feature main + IPC + bootstrap: `main/features/agents/` + `ipc/AgentsIpcController.ts` + `bootstrap/buildAgents.ts` + `shared/contracts/agents-ipc.ts`.
- Teste de infraestrutura real sem janela: `main/features/agents/infrastructure/TmuxAgentProbe.integration.spec.ts` (`describe.skipIf`).
- Painel à direita + hook com IPC: `renderer/features/agents/hooks/useAgentsOverview.ts`, `code-review/components/ReviewStatusLine.tsx` (estilo).

Efeitos colaterais
- `MainContainer.ts` tem 265 linhas físicas e está perto do limite (250 úteis). Wiring vai para `buildClaudeTerminal` / `buildBrowserPreview` para somar poucas linhas.
- `ProjectIdeShellPage.tsx` está em 254 linhas físicas (perto do limite). A lógica do painel vai para um hook próprio.
- `resolveRightInset` muda de assinatura: atualizar quem chama e testes.
- Sessões tmux do Claude que já existiam antes desta feature têm config antiga (sem `bento-browser`): só ganham o navegador ao reiniciar o Claude da aba.

Lacunas (viram T0)
- L1. Duas conexões CDP no mesmo Chromium (MCP + screencast do Bento) convivem sem atrapalhar.
- L2. `@playwright/mcp --cdp-endpoint` usa o navegador sem fechá-lo ao sair, e reconecta após "parar → iniciar" na mesma porta.
- L3. O screencast acompanha a página em que o MCP está agindo (página mais nova).
- L4. `WebSocket` global disponível no main do Electron 35.

---

## Fase 3: Causa

Causa do problema relatado: o MCP abre Chromium **headed** (sem `--headless` nos args do `~/.claude.json`), e a janela nova recebe foco do compositor. Evidência: args do `~/.claude.json` (sem `--headless`); o Playwright envia input por CDP, não move o cursor (Wayland nem permite). Tratamento: navegador sem janela + visualização dentro da IDE. Resto da fase: n/a (feature nova).

---

## Fase 4: Regras (Cn)

- C1. Complexidade ≤ 10 por função (`eslint.config.*:46`).
- C2. ≤ 250 linhas úteis por arquivo (`eslint.config.*:42-45`).
- C3. core-domain sem electron/react/fs/child_process (`eslint.config.*` bloco core-domain; `tests/fitness/architecture-layers.fitness.spec.ts:24`).
- C4. Features só se importam pelo `index.ts` (`tests/fitness/feature-boundaries.fitness.spec.ts`, FF-02).
- C5. Componentes `.tsx` não chamam `window.bentoApi` (só hooks) (`architecture-layers.fitness.spec.ts:70`).
- C6. Sem `any`; `exactOptionalPropertyTypes` (`eslint.config.*:41`, tsconfig).
- C7. IPC com zod no main e resposta `IpcResponse` (`AgentsIpcController.ts`, `TaskTabIpcController.ts:41`).
- C8. Testes sem abrir janela; e2e só com o ok da usuária (memória `feedback-nao-abrir-janela-nos-testes`).
- C9. Binário do Claude intocado; só flags oficiais (`ClaudeTerminalLauncher.ts:66`).
- C10. Sem dependência nova sem perguntar (vale `npx @playwright/mcp`, que já é usado hoje).
- C11. Comentários e mensagens em português; arquivos de config privados 0600/0700 (`IdeMcpRuntime.ts:32-44`).

Padrão: classes com `deps` no construtor, `public`/`private` explícitos, `index.ts` por feature, specs `*.spec.ts` ao lado, integração `*.integration.spec.ts` com `skipIf`.

---

## Fase 5: Estratégias

- **E1 (escolhida)**: Chromium headless por aba, iniciado pelo Bento; MCP `bento-browser` com `--cdp-endpoint`; screencast CDP para painel no renderer. Isolamento total, nada de janela, Playwright completo. Custo médio; risco nas lacunas L1–L4 (T0 cobre antes de codar).
- E2: um Chromium global com um `BrowserContext` por aba. Mais leve, mas `--cdp-endpoint` faz o MCP usar o contexto padrão do navegador → abas compartilhariam cookies (quebra "sessões independentes").
- E3: WebContentsView do Electron + `--remote-debugging-port` no app. Página nativa na IDE, mas o endpoint expõe o próprio Bento ao Playwright e não isola sessão. Descartada por segurança.

Por que E1: única que cumpre isolamento por aba e segurança sem mexer no processo do app; usa só flags oficiais (C9) e nenhuma dependência nova (C10); testável sem janela (C8).

Riscos e reversão
- Memória: ~100–200 MB por aba com Claude aberto `[suposição]`. Mitigação: o navegador só sobe com o Claude CLI; "parar" no painel.
- Porta ocupada (processo órfão): erro claro no painel, sem matar processo alheio.
- Reversão: `BROWSER_PREVIEW_ENABLED = false` (main e renderer) desliga a injeção do MCP e esconde o botão; nada mais muda.

---

## Fase 6: Tarefas

### T0 - Provar os pontos incertos (sem janela, fora do código do Bento)
Objetivo: confirmar L1–L4 antes de escrever a feature.
Regras: C8, C10
Arquivos: `<scratchpad>/poc/poc.mjs` (criar), `<scratchpad>/poc/frames/` (saída)
Depende de: nenhuma

Subtarefas
- [x] T0.1 Escrever o script da prova
      Arquivo: `<scratchpad>/poc/poc.mjs`
      Código:
      ```js
      import { spawn } from 'node:child_process';
      import fs from 'node:fs';
      import os from 'node:os';
      import path from 'node:path';

      const CHROME = path.join(os.homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
      const PORT = 39399;
      const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'frames');
      fs.mkdirSync(OUT, { recursive: true });
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

      function startChrome() {
        const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'poc-chrome-'));
        return spawn(CHROME, ['--headless=new', '--no-first-run', `--remote-debugging-port=${PORT}`,
          '--remote-debugging-address=127.0.0.1', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
      }
      async function endpoint() {
        for (let i = 0; i < 60; i++) {
          try { return await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(150); }
        }
        throw new Error('chrome não subiu');
      }

      // Cliente CDP mínimo (L4: WebSocket global).
      function cdp(wsUrl) {
        const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map(); const listeners = [];
        ws.onmessage = (m) => { const msg = JSON.parse(m.data);
          if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); } else listeners.forEach((l) => l(msg)); };
        const send = (method, params = {}, sessionId) => new Promise((res) => { const i = ++id; pending.set(i, res);
          ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params })); });
        return new Promise((res) => (ws.onopen = () => res({ send, on: (l) => listeners.push(l), close: () => ws.close() })));
      }

      // Cliente MCP stdio mínimo.
      function mcp() {
        const p = spawn('npx', ['-y', '@playwright/mcp@latest', '--cdp-endpoint', `http://127.0.0.1:${PORT}`], { stdio: ['pipe', 'pipe', 'inherit'] });
        let buf = ''; let id = 0; const pending = new Map();
        p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1);
          try { const m = JSON.parse(line); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } } catch {} } });
        const call = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n'); });
        const notify = (method) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
        return { p, call, notify, tool: (name, args) => call('tools/call', { name, arguments: args }) };
      }
      const text = (r) => JSON.stringify(r.result ?? r.error).slice(0, 400);

      let chrome = startChrome();
      const ver = await endpoint();
      console.log('L4 WebSocket global:', typeof WebSocket);

      // Screencast do "Bento" seguindo a página mais nova (L1, L3).
      const c = await cdp(ver.webSocketDebuggerUrl);
      const targets = new Map(); let current = null; let frames = 0;
      async function follow() {
        const pages = [...targets.values()].filter((t) => t.type === 'page');
        const next = pages.at(-1); if (!next || next.targetId === current?.targetId) return;
        if (current) await c.send('Page.stopScreencast', {}, current.sessionId);
        const r = await c.send('Target.attachToTarget', { targetId: next.targetId, flatten: true });
        current = { targetId: next.targetId, sessionId: r.result.sessionId };
        await c.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 800, maxHeight: 600 }, current.sessionId);
      }
      c.on(async (m) => {
        if (m.method === 'Page.screencastFrame' && m.sessionId === current?.sessionId) {
          frames++; fs.writeFileSync(path.join(OUT, `f${String(frames).padStart(3, '0')}.jpg`), Buffer.from(m.params.data, 'base64'));
          await c.send('Page.screencastFrameAck', { sessionId: m.params.sessionId }, m.sessionId); return;
        }
        const info = m.params?.targetInfo;
        if (info && (m.method === 'Target.targetCreated' || m.method === 'Target.targetInfoChanged')) targets.set(info.targetId, info);
        if (m.method === 'Target.targetDestroyed') targets.delete(m.params.targetId);
        if (m.method?.startsWith('Target.')) await follow();
      });
      await c.send('Target.setDiscoverTargets', { discover: true });

      // MCP do Playwright agindo no mesmo Chromium.
      const m = mcp();
      console.log('init', text(await m.call('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'poc', version: '0' } })));
      m.notify('notifications/initialized');
      const page = 'data:text/html,<title>poc</title><button onclick="document.title=\'clicou\';document.body.style.background=\'tomato\'">Clique</button>';
      console.log('navigate', text(await m.tool('browser_navigate', { url: page })));
      const snap = text(await m.tool('browser_snapshot', {}));
      const ref = /ref=(e\d+)/.exec(snap.replace(/\\"/g, '"'))?.[1];
      console.log('ref do botão:', ref);
      console.log('click', text(await m.tool('browser_click', { element: 'Clique', ref })));
      await sleep(1000);
      console.log('L1/L3 frames recebidos durante o uso do MCP:', frames);

      // L2a: MCP sai sem fechar o navegador.
      m.p.kill(); await sleep(1000);
      console.log('L2a navegador vivo após MCP sair:', await endpoint().then(() => 'sim', () => 'não'));

      // L2b: parar e iniciar na mesma porta; um MCP já aberto reconecta?
      const m2 = mcp();
      await m2.call('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'poc', version: '0' } });
      m2.notify('notifications/initialized');
      await m2.tool('browser_navigate', { url: page });
      c.close(); chrome.kill(); await sleep(1000);
      chrome = startChrome(); await endpoint();
      console.log('L2b navigate após reinício:', text(await m2.tool('browser_navigate', { url: page })));
      m2.p.kill(); chrome.kill();
      console.log('fim');
      process.exit(0);
      ```
- [x] T0.2 Rodar com Node (sem janela: o Chromium é `--headless=new`)
      Comando: `cd <scratchpad>/poc && timeout 120 node poc.mjs`
- [x] T0.3 Abrir 2–3 quadros salvos (Read da imagem) e conferir: botão visível e, depois do clique, fundo vermelho.
- [x] T0.4 Conferir L4 no Electron do projeto (sem janela):
      Comando: `ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron -e "console.log(typeof WebSocket, typeof fetch)"`
- [x] T0.5 Registrar resultado de L1–L4 neste plano (seção "Resultado da T0").

Critérios de aceite
- [ ] `frames > 0` e quadros mostram a página antes e depois do clique (L1, L3).
- [ ] "L2a navegador vivo após MCP sair: sim".
- [ ] L2b: navigate após reinício retorna sem erro. Se falhar: plano muda para "parar" só pausar a visualização (não matar o processo) ou reiniciar o Claude da aba; avisar a usuária.
- [x] T0.4 imprime `function function`. Se não: perguntar se pode adicionar a dependência `ws` (C10).
- [ ] Nenhuma janela aberta; nenhum arquivo do repo alterado.

Verificação da tarefa: saída do `node poc.mjs` + quadros lidos.

---

### T1 - Domínio do navegador (core-domain)
Objetivo: tipos e regras puras: estado, porta por aba, escolha da página a transmitir.
Regras: C1, C3, C6, C11
Arquivos: `packages/core-domain/src/features/browser-preview/{domain/BrowserPreview.ts, domain/BrowserPreview.spec.ts, index.ts}` (criar); `packages/core-domain/src/index.ts` (editar)
Depende de: T0

Subtarefas
- [x] T1.1 Domínio
      Arquivo: `packages/core-domain/src/features/browser-preview/domain/BrowserPreview.ts`
      Código:
      ```ts
      export type BrowserPreviewStatus = 'stopped' | 'starting' | 'running' | 'error';

      export interface BrowserPreviewStateDto {
        readonly tabId: string;
        readonly status: BrowserPreviewStatus;
        /** URL da página que está sendo transmitida; null sem página. */
        readonly url: string | null;
        readonly error: string | null;
      }

      export interface PageTargetInfo {
        readonly targetId: string;
        readonly type: string;
        readonly url: string;
      }

      export const BROWSER_DEBUG_PORT_BASE = 39300;
      const MAX_PORT_OFFSET = 20000;

      /** Porta de depuração fixa por aba: "parar e iniciar" volta na mesma porta e o MCP reencontra o navegador. */
      export function debugPortForTab(portOffset: number): number {
        if (!Number.isInteger(portOffset) || portOffset < 0 || portOffset > MAX_PORT_OFFSET) {
          throw new Error('portOffset inválido para o navegador da aba.');
        }
        return BROWSER_DEBUG_PORT_BASE + portOffset;
      }

      /** Página a transmitir: a mais nova (é onde o Playwright está agindo). Ordem = ordem de criação. */
      export function pickScreencastTarget(targets: ReadonlyArray<PageTargetInfo>): PageTargetInfo | null {
        const pages = targets.filter((target) => target.type === 'page' && !target.url.startsWith('devtools://'));
        return pages.at(-1) ?? null;
      }

      export function stoppedState(tabId: string): BrowserPreviewStateDto {
        return { tabId, status: 'stopped', url: null, error: null };
      }
      ```
- [x] T1.2 Testes
      Arquivo: `packages/core-domain/src/features/browser-preview/domain/BrowserPreview.spec.ts`
      Código:
      ```ts
      import { describe, expect, it } from 'vitest';
      import { BROWSER_DEBUG_PORT_BASE, debugPortForTab, pickScreencastTarget, stoppedState } from './BrowserPreview';

      describe('debugPortForTab', () => {
        it('soma o portOffset da aba à base', () => {
          expect(debugPortForTab(0)).toBe(BROWSER_DEBUG_PORT_BASE);
          expect(debugPortForTab(40)).toBe(BROWSER_DEBUG_PORT_BASE + 40);
        });
        it('recusa offset inválido', () => {
          expect(() => debugPortForTab(-1)).toThrow();
          expect(() => debugPortForTab(1.5)).toThrow();
          expect(() => debugPortForTab(20001)).toThrow();
        });
      });

      describe('pickScreencastTarget', () => {
        it('escolhe a página mais nova e ignora o que não é página', () => {
          const picked = pickScreencastTarget([
            { targetId: 'a', type: 'page', url: 'about:blank' },
            { targetId: 'w', type: 'service_worker', url: 'https://x' },
            { targetId: 'b', type: 'page', url: 'https://app.local' },
            { targetId: 'd', type: 'page', url: 'devtools://devtools' }
          ]);
          expect(picked?.targetId).toBe('b');
        });
        it('sem páginas: null', () => {
          expect(pickScreencastTarget([])).toBeNull();
        });
      });

      it('stoppedState', () => {
        expect(stoppedState('t1')).toEqual({ tabId: 't1', status: 'stopped', url: null, error: null });
      });
      ```
- [x] T1.3 Exportar
      Arquivo: `packages/core-domain/src/features/browser-preview/index.ts`
      Código:
      ```ts
      export * from './domain/BrowserPreview';
      ```
      Arquivo: `packages/core-domain/src/index.ts` (acrescentar ao fim)
      Código:
      ```ts
      export * from './features/browser-preview';
      ```

Critérios de aceite
- [ ] `yarn vitest run packages/core-domain/src/features/browser-preview` verde (6 testes).
- [ ] Fitness FF-01 verde (core-domain sem fs/electron).

Verificação da tarefa: `yarn check:all && yarn build`

---

### T2 - Contrato IPC e preload
Objetivo: canais e API tipada para o renderer iniciar/parar/assistir e receber quadros e estado.
Regras: C5, C6, C7
Arquivos: `packages/desktop-shell/src/shared/contracts/browser-preview-ipc.ts` (criar); `shared/contracts/workspaces-ipc.ts`, `preload/index.ts` (editar)
Depende de: T1

Subtarefas
- [x] T2.1 Contrato
      Arquivo: `packages/desktop-shell/src/shared/contracts/browser-preview-ipc.ts`
      Código:
      ```ts
      import { type BrowserPreviewStateDto } from '@bento/core-domain';
      import { type IpcResponse } from './workspaces-ipc';

      export const BROWSER_PREVIEW_IPC_CHANNELS = {
        START: 'bento:browser:start',
        STOP: 'bento:browser:stop',
        STATE: 'bento:browser:state',
        WATCH: 'bento:browser:watch',
        UNWATCH: 'bento:browser:unwatch',
        FRAME_EVENT: 'bento:browser:frame',
        STATE_EVENT: 'bento:browser:state-changed'
      } as const;

      export interface BrowserFrameDto {
        readonly tabId: string;
        /** JPEG em base64, direto do screencast do Chromium. */
        readonly data: string;
        readonly url: string | null;
      }

      export interface BrowserWatchRequest {
        readonly tabId: string;
        readonly width: number;
        readonly height: number;
      }

      export interface BrowserPreviewBridgeApi {
        start(tabId: string): Promise<IpcResponse<BrowserPreviewStateDto>>;
        stop(tabId: string): Promise<IpcResponse<BrowserPreviewStateDto>>;
        state(tabId: string): Promise<IpcResponse<BrowserPreviewStateDto>>;
        watch(request: BrowserWatchRequest): Promise<IpcResponse<null>>;
        unwatch(tabId: string): Promise<IpcResponse<null>>;
        onFrame(listener: (frame: BrowserFrameDto) => void): () => void;
        onState(listener: (state: BrowserPreviewStateDto) => void): () => void;
      }
      ```
- [x] T2.2 Incluir na `BentoApi`
      Arquivo: `shared/contracts/workspaces-ipc.ts` (junto de `readonly agents: AgentsBridgeApi;`, linha ~71)
      Código:
      ```ts
      import { type BrowserPreviewBridgeApi } from './browser-preview-ipc';
      // dentro de BentoApi:
        readonly browserPreview: BrowserPreviewBridgeApi;
      ```
- [x] T2.3 Preload (imitar `agents` em `preload/index.ts:173` e os listeners de `:88-90`)
      Arquivo: `packages/desktop-shell/src/preload/index.ts`
      Código:
      ```ts
      import {
        BROWSER_PREVIEW_IPC_CHANNELS,
        type BrowserFrameDto
      } from '../shared/contracts/browser-preview-ipc';
      import { type BrowserPreviewStateDto } from '@bento/core-domain';
      // dentro de bentoApi, depois de agents:
        browserPreview: {
          start: (tabId) => ipcRenderer.invoke(BROWSER_PREVIEW_IPC_CHANNELS.START, { tabId }),
          stop: (tabId) => ipcRenderer.invoke(BROWSER_PREVIEW_IPC_CHANNELS.STOP, { tabId }),
          state: (tabId) => ipcRenderer.invoke(BROWSER_PREVIEW_IPC_CHANNELS.STATE, { tabId }),
          watch: (request) => ipcRenderer.invoke(BROWSER_PREVIEW_IPC_CHANNELS.WATCH, request),
          unwatch: (tabId) => ipcRenderer.invoke(BROWSER_PREVIEW_IPC_CHANNELS.UNWATCH, { tabId }),
          onFrame: (listener) => {
            const handler = (_event: Electron.IpcRendererEvent, frame: BrowserFrameDto) => listener(frame);
            ipcRenderer.on(BROWSER_PREVIEW_IPC_CHANNELS.FRAME_EVENT, handler);
            return () => ipcRenderer.removeListener(BROWSER_PREVIEW_IPC_CHANNELS.FRAME_EVENT, handler);
          },
          onState: (listener) => {
            const handler = (_event: Electron.IpcRendererEvent, state: BrowserPreviewStateDto) => listener(state);
            ipcRenderer.on(BROWSER_PREVIEW_IPC_CHANNELS.STATE_EVENT, handler);
            return () => ipcRenderer.removeListener(BROWSER_PREVIEW_IPC_CHANNELS.STATE_EVENT, handler);
          }
        },
      ```

Critérios de aceite
- [ ] `yarn typecheck` verde (o main ainda não registra handlers; nada chama a API).
- [ ] Preload ≤ 250 linhas úteis (hoje 178 físicas).

Verificação da tarefa: `yarn check:all`

---

### T3 - Infraestrutura: localizar e controlar o Chromium headless
Objetivo: achar o binário, subir/parar o processo sem janela, com perfil temporário privado.
Regras: C1, C2, C6, C10, C11
Arquivos: `main/features/browser-preview/infrastructure/{ChromiumLocator.ts, ChromiumLocator.spec.ts, HeadlessBrowserProcess.ts}` (criar)
Depende de: T1

Subtarefas
- [x] T3.1 Localizador
      Arquivo: `packages/desktop-shell/src/main/features/browser-preview/infrastructure/ChromiumLocator.ts`
      Código:
      ```ts
      import { constants, promises as fs } from 'node:fs';
      import os from 'node:os';
      import path from 'node:path';

      const BUILD_PATTERN = /^chromium-(\d+)$/;
      const BINARY_DIRS = ['chrome-linux64', 'chrome-linux'];

      async function isExecutable(file: string): Promise<boolean> {
        return fs.access(file, constants.X_OK).then(() => true, () => false);
      }

      /** Ordena os builds do cache do Playwright do mais novo para o mais antigo. */
      export function sortBuilds(entries: ReadonlyArray<string>): string[] {
        return entries
          .filter((name) => BUILD_PATTERN.test(name))
          .sort((a, b) => Number(BUILD_PATTERN.exec(b)?.[1]) - Number(BUILD_PATTERN.exec(a)?.[1]));
      }

      /** Usa o Chromium que o Playwright já baixou; `BENTO_BROWSER_PATH` sobrescreve. */
      export async function findChromiumBinary(
        env: NodeJS.ProcessEnv = process.env,
        home: string = os.homedir()
      ): Promise<string | null> {
        if (env.BENTO_BROWSER_PATH) {
          return (await isExecutable(env.BENTO_BROWSER_PATH)) ? env.BENTO_BROWSER_PATH : null;
        }
        const root = env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(home, '.cache', 'ms-playwright');
        const entries = await fs.readdir(root).catch(() => [] as string[]);
        for (const build of sortBuilds(entries)) {
          for (const dir of BINARY_DIRS) {
            const candidate = path.join(root, build, dir, 'chrome');
            if (await isExecutable(candidate)) {
              return candidate;
            }
          }
        }
        return null;
      }
      ```
- [x] T3.2 Teste do localizador
      Arquivo: `.../infrastructure/ChromiumLocator.spec.ts`
      Código:
      ```ts
      import fs from 'node:fs';
      import os from 'node:os';
      import path from 'node:path';
      import { describe, expect, it } from 'vitest';
      import { findChromiumBinary, sortBuilds } from './ChromiumLocator';

      describe('ChromiumLocator', () => {
        it('ordena builds do mais novo para o mais antigo e ignora outros nomes', () => {
          expect(sortBuilds(['chromium-1217', 'ffmpeg-1011', 'chromium-1255', 'chromium_headless_shell-1255'])).toEqual([
            'chromium-1255',
            'chromium-1217'
          ]);
        });

        it('acha o executável no cache e cai fora sem cache', async () => {
          const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-pw-'));
          const dir = path.join(root, 'chromium-1300', 'chrome-linux64');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, 'chrome'), '#!/bin/sh\n', { mode: 0o755 });
          expect(await findChromiumBinary({ PLAYWRIGHT_BROWSERS_PATH: root })).toBe(path.join(dir, 'chrome'));
          expect(await findChromiumBinary({ PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'nada') })).toBeNull();
          fs.rmSync(root, { recursive: true, force: true });
        });
      });
      ```
- [x] T3.3 Processo
      Arquivo: `.../infrastructure/HeadlessBrowserProcess.ts`
      Código:
      ```ts
      import { type ChildProcess, spawn } from 'node:child_process';
      import { promises as fs } from 'node:fs';

      export interface BrowserEndpoint {
        /** Para o `--cdp-endpoint` do MCP. */
        readonly httpUrl: string;
        /** Para a conexão CDP do screencast. */
        readonly wsUrl: string;
      }

      export interface HeadlessBrowserOptions {
        readonly binary: string;
        readonly port: number;
        readonly profileDir: string;
      }

      // Sem janela no sistema: nada recebe foco. O desenho da página continua igual ao de um Chromium com janela.
      const BASE_ARGS = [
        '--headless=new',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--window-size=1280,800',
        '--remote-debugging-address=127.0.0.1'
      ];
      const START_TIMEOUT_MS = 10_000;

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      async function readEndpoint(port: number): Promise<BrowserEndpoint | null> {
        const httpUrl = `http://127.0.0.1:${port}`;
        try {
          const response = await fetch(`${httpUrl}/json/version`);
          if (!response.ok) {
            return null;
          }
          const body = (await response.json()) as { webSocketDebuggerUrl?: string };
          return body.webSocketDebuggerUrl ? { httpUrl, wsUrl: body.webSocketDebuggerUrl } : null;
        } catch {
          return null;
        }
      }

      function killGroup(child: ChildProcess, signal: NodeJS.Signals): void {
        try {
          if (child.pid) {
            process.kill(-child.pid, signal);
          }
        } catch {
          // grupo já saiu
        }
      }

      /** Um Chromium headless com perfil próprio (0700), apagado ao parar. */
      export class HeadlessBrowserProcess {
        private child: ChildProcess | null = null;

        public constructor(private readonly options: HeadlessBrowserOptions) {}

        public isRunning(): boolean {
          return this.child !== null;
        }

        public async start(onExit: () => void): Promise<BrowserEndpoint> {
          if (await readEndpoint(this.options.port)) {
            throw new Error(`A porta ${this.options.port} já está em uso por outro processo.`);
          }
          await fs.rm(this.options.profileDir, { recursive: true, force: true });
          await fs.mkdir(this.options.profileDir, { recursive: true, mode: 0o700 });
          const child = spawn(
            this.options.binary,
            [...BASE_ARGS, `--remote-debugging-port=${this.options.port}`, `--user-data-dir=${this.options.profileDir}`, 'about:blank'],
            // detached: o Chromium vira líder de um grupo; parar mata o grupo todo (a T0 mostrou que
            // matar só o processo principal deixa os renderers órfãos).
            { stdio: 'ignore', detached: true }
          );
          this.child = child;
          child.once('exit', () => {
            if (this.child === child) {
              this.child = null;
              onExit();
            }
          });
          return this.waitReady();
        }

        public async stop(): Promise<void> {
          const child = this.child;
          this.child = null;
          if (child && child.exitCode === null) {
            const exited = new Promise((resolve) => child.once('exit', resolve));
            killGroup(child, 'SIGTERM');
            await Promise.race([exited, sleep(3000)]);
            if (child.exitCode === null) {
              killGroup(child, 'SIGKILL');
            }
          }
          await fs.rm(this.options.profileDir, { recursive: true, force: true });
        }

        private async waitReady(): Promise<BrowserEndpoint> {
          const deadline = Date.now() + START_TIMEOUT_MS;
          while (Date.now() < deadline) {
            if (!this.child) {
              throw new Error('O navegador fechou ao iniciar.');
            }
            const endpoint = await readEndpoint(this.options.port);
            if (endpoint) {
              return endpoint;
            }
            await sleep(150);
          }
          await this.stop();
          throw new Error('O navegador não respondeu a tempo.');
        }
      }
      ```

Critérios de aceite
- [ ] Spec do localizador verde.
- [ ] Porta ocupada → erro "A porta N já está em uso" (coberto na T5.3).

Verificação da tarefa: `yarn check:all`

---

### T4 - Infraestrutura: CDP e screencast
Objetivo: cliente CDP mínimo (WebSocket nativo) e sessão de screencast que segue a página mais nova.
Regras: C1, C2, C6, C10
Arquivos: `.../infrastructure/{CdpConnection.ts, ScreencastSession.ts}` (criar)
Depende de: T1, T3

Subtarefas
- [x] T4.1 Cliente CDP
      Arquivo: `.../infrastructure/CdpConnection.ts`
      Código:
      ```ts
      export type CdpParams = Record<string, unknown>;

      export interface CdpEvent {
        readonly method: string;
        readonly params: CdpParams;
        readonly sessionId?: string | undefined;
      }

      interface CdpMessage {
        readonly id?: number;
        readonly result?: CdpParams;
        readonly error?: { readonly message: string };
        readonly method?: string;
        readonly params?: CdpParams;
        readonly sessionId?: string;
      }

      interface Pending {
        readonly resolve: (value: CdpParams) => void;
        readonly reject: (error: Error) => void;
      }

      /** Cliente mínimo do Chrome DevTools Protocol sobre o WebSocket nativo do Node (sem dependência nova). */
      export class CdpConnection {
        private nextId = 1;
        private readonly pending = new Map<number, Pending>();
        private readonly listeners = new Set<(event: CdpEvent) => void>();

        private constructor(private readonly socket: WebSocket) {
          socket.addEventListener('message', (message) => this.handle(String(message.data)));
          socket.addEventListener('close', () => this.failAll(new Error('Conexão com o navegador encerrada.')));
        }

        public static open(wsUrl: string, timeoutMs = 5000): Promise<CdpConnection> {
          return new Promise((resolve, reject) => {
            const socket = new WebSocket(wsUrl);
            const timer = setTimeout(() => {
              socket.close();
              reject(new Error('O navegador não respondeu.'));
            }, timeoutMs);
            socket.addEventListener('open', () => {
              clearTimeout(timer);
              resolve(new CdpConnection(socket));
            }, { once: true });
            socket.addEventListener('error', () => {
              clearTimeout(timer);
              reject(new Error('Falha ao conectar no navegador.'));
            }, { once: true });
          });
        }

        public send(method: string, params: CdpParams = {}, sessionId?: string): Promise<CdpParams> {
          const id = this.nextId++;
          const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
          return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.socket.send(JSON.stringify(payload));
          });
        }

        public onEvent(listener: (event: CdpEvent) => void): () => void {
          this.listeners.add(listener);
          return () => {
            this.listeners.delete(listener);
          };
        }

        public close(): void {
          this.socket.close();
        }

        private handle(raw: string): void {
          const message = JSON.parse(raw) as CdpMessage;
          if (typeof message.id === 'number') {
            this.settle(message.id, message);
            return;
          }
          if (message.method) {
            const event: CdpEvent = { method: message.method, params: message.params ?? {}, sessionId: message.sessionId };
            this.listeners.forEach((listener) => listener(event));
          }
        }

        private settle(id: number, message: CdpMessage): void {
          const pending = this.pending.get(id);
          this.pending.delete(id);
          if (message.error) {
            pending?.reject(new Error(message.error.message));
            return;
          }
          pending?.resolve(message.result ?? {});
        }

        private failAll(error: Error): void {
          this.pending.forEach((pending) => pending.reject(error));
          this.pending.clear();
        }
      }
      ```
- [x] T4.2 Screencast
      Arquivo: `.../infrastructure/ScreencastSession.ts`
      Código:
      ```ts
      import { type PageTargetInfo, pickScreencastTarget } from '@bento/core-domain';
      import { type CdpConnection, type CdpEvent } from './CdpConnection';

      export interface ScreencastFrame {
        readonly data: string;
        readonly url: string | null;
      }

      export interface ScreencastSize {
        readonly width: number;
        readonly height: number;
      }

      const TARGET_EVENTS = new Set(['Target.targetCreated', 'Target.targetInfoChanged', 'Target.targetDestroyed']);

      /**
       * Transmite a página mais nova do navegador. Só lê: nunca manda input, então não disputa com o
       * Playwright, que usa a própria conexão CDP.
       */
      export class ScreencastSession {
        private readonly targets = new Map<string, PageTargetInfo>();
        private current: { readonly targetId: string; readonly sessionId: string } | null = null;
        private unsubscribe: (() => void) | null = null;
        private queue: Promise<void> = Promise.resolve();

        public constructor(
          private readonly cdp: CdpConnection,
          private readonly size: ScreencastSize,
          private readonly onFrame: (frame: ScreencastFrame) => void
        ) {}

        public async start(): Promise<void> {
          this.unsubscribe = this.cdp.onEvent((event) => this.handle(event));
          await this.cdp.send('Target.setDiscoverTargets', { discover: true });
          const { targetInfos } = (await this.cdp.send('Target.getTargets')) as { targetInfos: PageTargetInfo[] };
          targetInfos.forEach((target) => this.targets.set(target.targetId, target));
          this.follow();
          await this.queue;
        }

        public async stop(): Promise<void> {
          this.unsubscribe?.();
          this.unsubscribe = null;
          await this.queue;
          await this.detach();
        }

        private handle(event: CdpEvent): void {
          if (event.method === 'Page.screencastFrame') {
            void this.frame(event);
            return;
          }
          if (!TARGET_EVENTS.has(event.method)) {
            return;
          }
          const info = (event.params as { targetInfo?: PageTargetInfo }).targetInfo;
          if (event.method === 'Target.targetDestroyed') {
            this.targets.delete(String(event.params.targetId));
          } else if (info) {
            this.targets.set(info.targetId, info);
          }
          this.follow();
        }

        private async frame(event: CdpEvent): Promise<void> {
          const current = this.current;
          if (!current || event.sessionId !== current.sessionId) {
            return;
          }
          const params = event.params as { data: string; sessionId: number };
          await this.cdp.send('Page.screencastFrameAck', { sessionId: params.sessionId }, current.sessionId).catch(() => undefined);
          this.onFrame({ data: params.data, url: this.targets.get(current.targetId)?.url ?? null });
        }

        /** Serializa as trocas de página para não abrir duas transmissões ao mesmo tempo. */
        private follow(): void {
          this.queue = this.queue.then(() => this.followNow()).catch(() => undefined);
        }

        private async followNow(): Promise<void> {
          const next = pickScreencastTarget([...this.targets.values()]);
          if (next?.targetId === this.current?.targetId) {
            return;
          }
          await this.detach();
          if (!next) {
            return;
          }
          const { sessionId } = (await this.cdp.send('Target.attachToTarget', { targetId: next.targetId, flatten: true })) as {
            sessionId: string;
          };
          this.current = { targetId: next.targetId, sessionId };
          await this.cdp.send(
            'Page.startScreencast',
            { format: 'jpeg', quality: 60, maxWidth: this.size.width, maxHeight: this.size.height, everyNthFrame: 1 },
            sessionId
          );
        }

        private async detach(): Promise<void> {
          const current = this.current;
          this.current = null;
          if (!current) {
            return;
          }
          await this.cdp.send('Page.stopScreencast', {}, current.sessionId).catch(() => undefined);
          await this.cdp.send('Target.detachFromTarget', { sessionId: current.sessionId }).catch(() => undefined);
        }
      }
      ```

Critérios de aceite
- [ ] typecheck/lint verdes; cobertura real na T5.3 (integração com Chromium).

Verificação da tarefa: `yarn check:all`

---

### T5 - Registro por aba, IPC e wiring
Objetivo: um navegador por aba, com estado, transmissão sob demanda, IPC e limpeza ao fechar aba/app.
Regras: C1, C2, C4, C7, C8, C11
Arquivos: `.../browser-preview/{application/BrowserPreviewRegistry.ts, ipc/BrowserPreviewIpcController.ts, index.ts, infrastructure/BrowserPreview.integration.spec.ts}` (criar); `main/bootstrap/buildBrowserPreview.ts` (criar); `main/bootstrap/buildClaudeTerminal.ts`, `MainContainer.ts`, `task-tabs/ipc/TaskTabIpcController.ts` (editar)
Depende de: T2, T3, T4

Subtarefas
- [x] T5.1 Registro
      Arquivo: `packages/desktop-shell/src/main/features/browser-preview/application/BrowserPreviewRegistry.ts`
      Código:
      ```ts
      import path from 'node:path';
      import { type BrowserPreviewStateDto, debugPortForTab, stoppedState } from '@bento/core-domain';
      import { CdpConnection } from '../infrastructure/CdpConnection';
      import { type BrowserEndpoint, HeadlessBrowserProcess } from '../infrastructure/HeadlessBrowserProcess';
      import { type ScreencastFrame, ScreencastSession, type ScreencastSize } from '../infrastructure/ScreencastSession';

      export interface BrowserPreviewRegistryDeps {
        readonly findBinary: () => Promise<string | null>;
        /** Pasta privada onde ficam os perfis temporários (um por aba). */
        readonly profileRoot: string;
        readonly resolvePortOffset: (tabId: string) => Promise<number | null>;
        readonly emitState: (state: BrowserPreviewStateDto) => void;
        readonly emitFrame: (tabId: string, frame: ScreencastFrame) => void;
      }

      interface Entry {
        readonly process: HeadlessBrowserProcess;
        endpoint: BrowserEndpoint | null;
        state: BrowserPreviewStateDto;
        watch: { readonly cdp: CdpConnection; readonly session: ScreencastSession } | null;
      }

      /** Um Chromium headless por aba: sobe, para, e transmite a página só enquanto o painel estiver aberto. */
      export class BrowserPreviewRegistry {
        private readonly entries = new Map<string, Entry>();

        public constructor(private readonly deps: BrowserPreviewRegistryDeps) {}

        public state(tabId: string): BrowserPreviewStateDto {
          return this.entries.get(tabId)?.state ?? stoppedState(tabId);
        }

        /** Garante o navegador da aba e devolve o endpoint HTTP (para o `--cdp-endpoint` do MCP). */
        public async ensure(tabId: string): Promise<string> {
          const entry = await this.entryFor(tabId);
          if (entry.endpoint && entry.process.isRunning()) {
            return entry.endpoint.httpUrl;
          }
          this.update(tabId, { status: 'starting', error: null });
          try {
            entry.endpoint = await entry.process.start(() => this.handleExit(tabId));
            this.update(tabId, { status: 'running' });
            return entry.endpoint.httpUrl;
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Falha ao iniciar o navegador.';
            this.update(tabId, { status: 'error', error: message });
            throw error;
          }
        }

        public async stop(tabId: string): Promise<void> {
          const entry = this.entries.get(tabId);
          if (!entry) {
            return;
          }
          await this.unwatch(tabId);
          await entry.process.stop();
          entry.endpoint = null;
          this.update(tabId, { status: 'stopped', url: null, error: null });
        }

        public async watch(tabId: string, size: ScreencastSize): Promise<void> {
          const entry = this.entries.get(tabId);
          if (!entry?.endpoint || entry.watch) {
            return;
          }
          const cdp = await CdpConnection.open(entry.endpoint.wsUrl);
          const session = new ScreencastSession(cdp, size, (frame) => this.forward(tabId, frame));
          entry.watch = { cdp, session };
          await session.start();
        }

        public async unwatch(tabId: string): Promise<void> {
          const entry = this.entries.get(tabId);
          const watch = entry?.watch;
          if (!entry || !watch) {
            return;
          }
          entry.watch = null;
          await watch.session.stop().catch(() => undefined);
          watch.cdp.close();
        }

        public async remove(tabId: string): Promise<void> {
          await this.stop(tabId);
          this.entries.delete(tabId);
        }

        public async stopAll(): Promise<void> {
          await Promise.all([...this.entries.keys()].map((tabId) => this.remove(tabId)));
        }

        private async entryFor(tabId: string): Promise<Entry> {
          const existing = this.entries.get(tabId);
          if (existing) {
            return existing;
          }
          const [binary, portOffset] = await Promise.all([this.deps.findBinary(), this.deps.resolvePortOffset(tabId)]);
          if (!binary) {
            throw new Error('Chromium não encontrado. Rode `npx playwright install chromium` ou defina BENTO_BROWSER_PATH.');
          }
          if (portOffset === null) {
            throw new Error('Aba não encontrada.');
          }
          const profileDir = path.join(this.deps.profileRoot, tabId.replace(/[^A-Za-z0-9_-]/g, '_'));
          const browser = new HeadlessBrowserProcess({ binary, port: debugPortForTab(portOffset), profileDir });
          const entry: Entry = { process: browser, endpoint: null, state: stoppedState(tabId), watch: null };
          this.entries.set(tabId, entry);
          return entry;
        }

        private forward(tabId: string, frame: ScreencastFrame): void {
          if (frame.url !== this.state(tabId).url) {
            this.update(tabId, { url: frame.url });
          }
          this.deps.emitFrame(tabId, frame);
        }

        private handleExit(tabId: string): void {
          const entry = this.entries.get(tabId);
          if (entry) {
            entry.endpoint = null;
            void this.unwatch(tabId);
          }
          this.update(tabId, { status: 'stopped', url: null });
        }

        private update(tabId: string, patch: Partial<Omit<BrowserPreviewStateDto, 'tabId'>>): void {
          const entry = this.entries.get(tabId);
          const next = { ...this.state(tabId), ...patch };
          if (entry) {
            entry.state = next;
          }
          this.deps.emitState(next);
        }
      }
      ```
- [x] T5.2 IPC
      Arquivo: `.../browser-preview/ipc/BrowserPreviewIpcController.ts`
      Código:
      ```ts
      import { ipcMain } from 'electron';
      import { z } from 'zod';
      import { BROWSER_PREVIEW_IPC_CHANNELS } from '../../../../shared/contracts/browser-preview-ipc';
      import { type BrowserPreviewRegistry } from '../application/BrowserPreviewRegistry';

      const tabSchema = z.object({ tabId: z.string().min(1) });
      const watchSchema = tabSchema.extend({
        width: z.number().int().min(100).max(4000),
        height: z.number().int().min(100).max(4000)
      });

      async function respond<T>(run: () => Promise<T>) {
        try {
          return { ok: true, data: await run() };
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Erro no navegador da aba.';
          return { ok: false, error: { code: 'UNEXPECTED_ERROR', message } };
        }
      }

      export class BrowserPreviewIpcController {
        public constructor(private readonly registry: BrowserPreviewRegistry) {}

        public register(): void {
          const { registry } = this;
          const channels = BROWSER_PREVIEW_IPC_CHANNELS;
          ipcMain.handle(channels.START, (_e, payload: unknown) =>
            respond(async () => {
              const { tabId } = tabSchema.parse(payload);
              await registry.ensure(tabId);
              return registry.state(tabId);
            })
          );
          ipcMain.handle(channels.STOP, (_e, payload: unknown) =>
            respond(async () => {
              const { tabId } = tabSchema.parse(payload);
              await registry.stop(tabId);
              return registry.state(tabId);
            })
          );
          ipcMain.handle(channels.STATE, (_e, payload: unknown) =>
            respond(async () => registry.state(tabSchema.parse(payload).tabId))
          );
          ipcMain.handle(channels.WATCH, (_e, payload: unknown) =>
            respond(async () => {
              const { tabId, width, height } = watchSchema.parse(payload);
              await registry.watch(tabId, { width, height });
              return null;
            })
          );
          ipcMain.handle(channels.UNWATCH, (_e, payload: unknown) =>
            respond(async () => {
              await registry.unwatch(tabSchema.parse(payload).tabId);
              return null;
            })
          );
        }
      }
      ```
- [x] T5.3 Teste de integração com Chromium real (sem janela)
      Arquivo: `.../browser-preview/infrastructure/BrowserPreview.integration.spec.ts`
      Código:
      ```ts
      import fs from 'node:fs';
      import os from 'node:os';
      import path from 'node:path';
      import { afterAll, describe, expect, it } from 'vitest';
      import { BrowserPreviewRegistry } from '../application/BrowserPreviewRegistry';
      import { CdpConnection } from './CdpConnection';
      import { findChromiumBinary } from './ChromiumLocator';
      import { HeadlessBrowserProcess } from './HeadlessBrowserProcess';

      const binary = await findChromiumBinary();
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-browser-'));
      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      // Chromium headless de verdade: não abre janela nem pega foco.
      describe.skipIf(!binary)('navegador da aba (Chromium headless real)', () => {
        const frames: string[] = [];
        const registry = new BrowserPreviewRegistry({
          findBinary: async () => binary,
          profileRoot: root,
          resolvePortOffset: async () => 1980,
          emitState: () => undefined,
          emitFrame: (_tabId, frame) => frames.push(frame.url ?? '')
        });

        afterAll(async () => {
          await registry.stopAll();
          fs.rmSync(root, { recursive: true, force: true });
        });

        it('sobe, transmite a página aberta por outro cliente CDP e para limpando o perfil', async () => {
          const endpoint = await registry.ensure('tab1');
          expect(registry.state('tab1').status).toBe('running');
          await registry.watch('tab1', { width: 640, height: 480 });

          // "Playwright": outro cliente abre uma página.
          const version = (await (await fetch(`${endpoint}/json/version`)).json()) as { webSocketDebuggerUrl: string };
          const other = await CdpConnection.open(version.webSocketDebuggerUrl);
          await other.send('Target.createTarget', { url: 'data:text/html,<h1 style="font-size:80px">oi</h1>' });
          for (let i = 0; i < 40 && !frames.some((url) => url.startsWith('data:')); i++) {
            await sleep(100);
          }
          other.close();
          expect(frames.some((url) => url.startsWith('data:'))).toBe(true);

          await registry.stop('tab1');
          expect(registry.state('tab1').status).toBe('stopped');
          expect(fs.existsSync(path.join(root, 'tab1'))).toBe(false);
        }, 30_000);

        it('porta ocupada: erro claro, sem matar o outro processo', async () => {
          const port = 39300 + 1990;
          const squatter = new HeadlessBrowserProcess({ binary: binary ?? '', port, profileDir: path.join(root, 'sq') });
          await squatter.start(() => undefined);
          const clash = new BrowserPreviewRegistry({
            findBinary: async () => binary,
            profileRoot: root,
            resolvePortOffset: async () => 1990,
            emitState: () => undefined,
            emitFrame: () => undefined
          });
          await expect(clash.ensure('tab2')).rejects.toThrow('já está em uso');
          expect(clash.state('tab2').status).toBe('error');
          await squatter.stop();
        }, 30_000);
      });
      ```
- [x] T5.4 Index da feature
      Arquivo: `.../browser-preview/index.ts`
      Código:
      ```ts
      export { BrowserPreviewRegistry } from './application/BrowserPreviewRegistry';
      export { BrowserPreviewIpcController } from './ipc/BrowserPreviewIpcController';
      export { findChromiumBinary } from './infrastructure/ChromiumLocator';
      ```
- [x] T5.5 Bootstrap
      Arquivo: `packages/desktop-shell/src/main/bootstrap/buildBrowserPreview.ts`
      Código:
      ```ts
      import { type BrowserWindow } from 'electron';
      import { type TaskTabRepository } from '@bento/core-domain';
      import { BROWSER_PREVIEW_IPC_CHANNELS } from '../../shared/contracts/browser-preview-ipc';
      import { BrowserPreviewIpcController, BrowserPreviewRegistry, findChromiumBinary } from '../features/browser-preview';

      /** Desliga a feature inteira (MCP bento-browser e painel) trocando para false. */
      export const BROWSER_PREVIEW_ENABLED = true;

      export interface BrowserPreviewWiringDeps {
        readonly taskTabRepo: TaskTabRepository;
        readonly profileRoot: string;
        readonly getWindow: () => BrowserWindow | null;
      }

      export function buildBrowserPreview(deps: BrowserPreviewWiringDeps): {
        readonly registry: BrowserPreviewRegistry;
        readonly ipc: BrowserPreviewIpcController;
      } {
        const send = (channel: string, payload: unknown) => {
          const window = deps.getWindow();
          if (window && !window.isDestroyed()) {
            window.webContents.send(channel, payload);
          }
        };
        const registry = new BrowserPreviewRegistry({
          findBinary: () => findChromiumBinary(),
          profileRoot: deps.profileRoot,
          resolvePortOffset: async (tabId) => (await deps.taskTabRepo.findById(tabId))?.portOffset ?? null,
          emitState: (state) => send(BROWSER_PREVIEW_IPC_CHANNELS.STATE_EVENT, state),
          emitFrame: (tabId, frame) => send(BROWSER_PREVIEW_IPC_CHANNELS.FRAME_EVENT, { tabId, ...frame })
        });
        return { registry, ipc: new BrowserPreviewIpcController(registry) };
      }
      ```
      `[confirmar na execução: nome exato do campo portOffset no TaskTab devolvido por findById (TaskTab.ts:20)]`
- [x] T5.6 MainContainer (mínimo de linhas; se passar de 250 úteis, compactar como na Central de Agentes)
      Arquivo: `main/bootstrap/MainContainer.ts`
      Código:
      ```ts
      // imports
      import { type BrowserPreviewIpcController, type BrowserPreviewRegistry } from '../features/browser-preview';
      import { buildBrowserPreview } from './buildBrowserPreview';
      // campos
      private readonly browserPreview: { readonly registry: BrowserPreviewRegistry; readonly ipc: BrowserPreviewIpcController };
      private window: BrowserWindow | null = null;
      // no construtor, ANTES de buildClaudeTerminal:
      this.browserPreview = buildBrowserPreview({ taskTabRepo, profileRoot: resolveEnvOrConfigFile('BENTO_BROWSER_DIR', 'browser'), getWindow: () => this.window });
      // buildClaudeTerminal({ ..., browser: this.browserPreview.registry })
      // registerIpcHandlers(): this.browserPreview.ipc.register();
      // attachWindow(window): this.window = window;
      // shutdown(): void this.browserPreview.registry.stopAll();
      ```
- [x] T5.7 Fechar aba para o navegador
      Arquivo: `main/features/task-tabs/ipc/TaskTabIpcController.ts` (deps em ~`:92-96`; uso em `:153`)
      Código:
      ```ts
      // na interface de deps:
        /** Libera recursos ligados à aba (ex.: navegador headless). */
        readonly releaseTab?: (tabId: string) => Promise<void>;
      // no CLOSE, logo após this.deps.viewPool.remove(parsed.tabId):
        void this.deps.releaseTab?.(parsed.tabId);
      ```
      E no `MainContainer`, ao montar o `TaskTabIpcController`: `releaseTab: (tabId) => this.browserPreview.registry.remove(tabId)`.

Critérios de aceite
- [ ] Integração verde: quadro recebido de página aberta por outro cliente; perfil apagado ao parar; porta ocupada dá erro sem matar o outro.
- [ ] `ps` após o teste: nenhum `chrome --headless` órfão (`pgrep -f 'remote-debugging-port=4(1280|1290)'` vazio; portas 39300+1980/1990).
- [ ] Nenhuma janela aberta.

Verificação da tarefa: `yarn check:all && yarn build && pgrep -af 'headless=new' || echo sem-orfaos`

---

### T6 - Ligar o Claude da aba ao navegador (MCP `bento-browser`)
Objetivo: o `--mcp-config` da aba ganha o MCP do Playwright apontado para o navegador dela.
Regras: C9, C10, C11
Arquivos: `ide-mcp/infrastructure/IdeMcpRuntime.ts`, `bootstrap/buildClaudeTerminal.ts`, `task-tabs/infrastructure/ClaudeTerminalLauncher.ts`, `ide-mcp/infrastructure/IdeMcp.spec.ts` (editar)
Depende de: T5

Subtarefas
- [x] T6.1 Config com o servidor extra
      Arquivo: `IdeMcpRuntime.ts:31-45`
      Código:
      ```ts
      export const BROWSER_MCP_SERVER_NAME = 'bento-browser';

      /** MCP oficial do Playwright apontado para o navegador headless da aba (flag --cdp-endpoint). */
      export function browserMcpServer(cdpEndpoint: string) {
        return { type: 'stdio', command: 'npx', args: ['-y', '@playwright/mcp@latest', '--cdp-endpoint', cdpEndpoint] };
      }

      public async writeConfigForTab(tabId: string, cdpEndpoint: string | null = null): Promise<string> {
        await fs.mkdir(this.deps.directory, { recursive: true, mode: 0o700 });
        const file = path.join(this.deps.directory, `${tabId.replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
        const config = {
          mcpServers: {
            [MCP_SERVER_NAME]: {
              type: 'http',
              url: await this.server.url(),
              headers: { Authorization: `Bearer ${await this.identity.issueToken(tabId)}` }
            },
            ...(cdpEndpoint ? { [BROWSER_MCP_SERVER_NAME]: browserMcpServer(cdpEndpoint) } : {})
          }
        };
        await fs.writeFile(file, JSON.stringify(config), { mode: 0o600 });
        return file;
      }
      ```
- [x] T6.2 Subir o navegador antes de escrever a config (falha não impede o Claude de abrir)
      Arquivo: `bootstrap/buildClaudeTerminal.ts`
      Código:
      ```ts
      // deps: readonly browser?: { ensure: (tabId: string) => Promise<string> };
      prepareMcpConfig: async (tabId) => {
        const endpoint = deps.browser ? await deps.browser.ensure(tabId).catch(() => null) : null;
        return ideMcp.writeConfigForTab(tabId, endpoint);
      }
      ```
      E `MainContainer` passa `browser: BROWSER_PREVIEW_ENABLED ? this.browserPreview.registry : undefined` (respeitando `exactOptionalPropertyTypes`: usar spread condicional).
- [x] T6.3 Orientação ao Claude
      Arquivo: `ClaudeTerminalLauncher.ts:49-54` (acrescentar ao fim de `IDE_GUIDANCE`)
      Código:
      ```ts
        ' Para testar páginas no navegador, use as ferramentas do servidor bento-browser (o navegador da IDE, ' +
        'que a pessoa assiste ao vivo no painel Navegador), não as do servidor playwright.'
      ```
- [x] T6.4 Testes
      Arquivo: `IdeMcp.spec.ts` (novo `it`)
      Código:
      ```ts
      it('inclui o bento-browser só quando há endpoint', async () => {
        const runtime = new IdeMcpRuntime({ directory: dir, bridge: fakeBridge, resolveTab: async () => null });
        const withBrowser = JSON.parse(await fs.readFile(await runtime.writeConfigForTab('t1', 'http://127.0.0.1:39300'), 'utf8'));
        expect(withBrowser.mcpServers['bento-browser'].args).toContain('--cdp-endpoint');
        const without = JSON.parse(await fs.readFile(await runtime.writeConfigForTab('t2'), 'utf8'));
        expect(without.mcpServers['bento-browser']).toBeUndefined();
        await runtime.stop();
      });
      ```
      `[ajustar nomes dir/fakeBridge ao que o spec já usa]`

Critérios de aceite
- [ ] Spec verde; arquivo de config segue 0600.
- [ ] Chromium ausente → config sem `bento-browser`, Claude abre normalmente.
- [ ] Binário do Claude intocado (só `--mcp-config`/`--append-system-prompt`).

Verificação da tarefa: `yarn check:all && yarn build`

---

### T7 - Painel "Navegador" no renderer
Objetivo: botão na barra + painel à direita, estilo status line, com imagem ao vivo, URL, iniciar/parar.
Regras: C1, C2, C4, C5, C6, C11
Arquivos: `renderer/features/browser-preview/{hooks/useBrowserPreview.ts, components/BrowserPreviewPanel.tsx, components/BrowserButton.tsx, index.ts}` (criar); `task-tabs/hooks/useClaudePanelLayout.ts`, `task-tabs/components/ClaudePanelActions.tsx`, `task-tabs/components/ProjectIdeShellPage.tsx` (editar)
Depende de: T2, T5

Subtarefas
- [x] T7.1 Hook
      Arquivo: `renderer/features/browser-preview/hooks/useBrowserPreview.ts`
      Código:
      ```ts
      import { useCallback, useEffect, useState } from 'react';
      import { type BrowserPreviewStateDto, stoppedState } from '@bento/core-domain';

      export interface BrowserPreviewView {
        readonly state: BrowserPreviewStateDto;
        /** data URL do último quadro; null sem transmissão. */
        readonly frame: string | null;
        readonly start: () => Promise<void>;
        readonly stop: () => Promise<void>;
      }

      /** Estado do navegador da aba e quadros ao vivo, só enquanto o painel estiver aberto. */
      export function useBrowserPreview(tabId: string | null, open: boolean, width: number, height: number): BrowserPreviewView {
        const [state, setState] = useState<BrowserPreviewStateDto>(stoppedState(tabId ?? ''));
        const [frame, setFrame] = useState<string | null>(null);

        useEffect(() => {
          if (!tabId || !open) {
            return undefined;
          }
          const api = window.bentoApi.browserPreview;
          void api.state(tabId).then((response) => response.ok && setState(response.data));
          const offState = api.onState((next) => next.tabId === tabId && setState(next));
          const offFrame = api.onFrame((next) => next.tabId === tabId && setFrame(`data:image/jpeg;base64,${next.data}`));
          return () => {
            offState();
            offFrame();
            setFrame(null);
          };
        }, [tabId, open]);

        useEffect(() => {
          if (!tabId || !open || state.status !== 'running') {
            return undefined;
          }
          const api = window.bentoApi.browserPreview;
          void api.watch({ tabId, width: Math.max(100, width), height: Math.max(100, height) });
          return () => void api.unwatch(tabId);
        }, [tabId, open, state.status, width, height]);

        const start = useCallback(async () => {
          if (tabId) {
            const response = await window.bentoApi.browserPreview.start(tabId);
            if (!response.ok) {
              setState({ ...stoppedState(tabId), status: 'error', error: response.error.message });
            }
          }
        }, [tabId]);
        const stop = useCallback(async () => {
          if (tabId) {
            await window.bentoApi.browserPreview.stop(tabId);
            setFrame(null);
          }
        }, [tabId]);

        return { state, frame, start, stop };
      }
      ```
- [x] T7.2 Painel
      Arquivo: `renderer/features/browser-preview/components/BrowserPreviewPanel.tsx`
      Código:
      ```tsx
      import { type BrowserPreviewStatus } from '@bento/core-domain';
      import { useBrowserPreview } from '../hooks/useBrowserPreview';

      export interface BrowserPreviewPanelProps {
        readonly tabId: string | null;
        readonly widthPx: number;
        readonly onClose: () => void;
      }

      const STATUS_LABEL: Record<BrowserPreviewStatus, string> = {
        stopped: 'parado',
        starting: 'iniciando',
        running: 'ao vivo',
        error: 'erro'
      };
      const HEADER_PX = 36;

      /** Navegador headless da aba, ao vivo. Só assiste: quem age na página é o Playwright do Claude. */
      export function BrowserPreviewPanel({ tabId, widthPx, onClose }: BrowserPreviewPanelProps) {
        const height = Math.max(100, window.innerHeight - HEADER_PX - 72);
        const { state, frame, start, stop } = useBrowserPreview(tabId, true, widthPx, height);
        const running = state.status === 'running';
        return (
          <aside
            data-testid="browser-preview-panel"
            style={{ width: widthPx }}
            className="fixed bottom-0 right-0 top-[72px] z-30 flex flex-col border-l border-white/[0.08] bg-[#0f1115] font-mono text-xs"
          >
            <header className="flex h-9 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#14161b] px-1.5">
              <span className="flex h-6 items-center rounded-md bg-violet-300 px-2.5 font-semibold text-zinc-900">navegador</span>
              <span className={`px-2 ${running ? 'text-emerald-400' : 'text-zinc-500'}`}>● {STATUS_LABEL[state.status]}</span>
              <span className="min-w-0 flex-1 truncate text-zinc-400" title={state.url ?? ''}>{state.url ?? ''}</span>
              <button
                type="button"
                onClick={() => void (running ? stop() : start())}
                className="h-6 shrink-0 cursor-pointer rounded-md bg-white/[0.06] px-2.5 text-zinc-200 hover:bg-white/[0.12]"
              >
                {running ? 'parar' : 'iniciar'}
              </button>
              <button type="button" aria-label="Fechar navegador" onClick={onClose} className="h-6 w-6 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100">
                ✕
              </button>
            </header>
            <div className="m-2 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-black/30">
              {frame ? (
                <img src={frame} alt="Página do navegador da aba" className="max-h-full max-w-full object-contain" draggable={false} />
              ) : (
                <p className="px-4 text-center text-zinc-500">
                  {state.error ?? (running ? 'aguardando a primeira página' : 'navegador parado; o Claude o inicia ao abrir o CLI, ou clique em iniciar')}
                </p>
              )}
            </div>
          </aside>
        );
      }
      ```
- [x] T7.3 Botão
      Arquivo: `renderer/features/browser-preview/components/BrowserButton.tsx`
      Código:
      ```tsx
      import { Globe } from 'lucide-react';

      export function BrowserButton({ open, onToggle }: { readonly open: boolean; readonly onToggle: () => void }) {
        return (
          <button
            type="button"
            onClick={onToggle}
            title="Navegador da aba (ao vivo)"
            aria-label="Navegador"
            aria-pressed={open}
            data-testid="toggle-browser-button"
            className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border transition-colors ${
              open ? 'border-violet-400/40 bg-violet-500/15 text-violet-200' : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09]'
            }`}
          >
            <Globe size={12} strokeWidth={1.6} />
          </button>
        );
      }
      ```
- [x] T7.4 Index + flag do renderer
      Arquivo: `renderer/features/browser-preview/index.ts`
      Código:
      ```ts
      /** Espelha BROWSER_PREVIEW_ENABLED do main: esconde o botão e o painel quando false. */
      export const BROWSER_PANEL_ENABLED = true;
      export { BrowserPreviewPanel } from './components/BrowserPreviewPanel';
      export { BrowserButton } from './components/BrowserButton';
      ```
- [x] T7.5 Espaço à direita do Theia
      Arquivo: `task-tabs/hooks/useClaudePanelLayout.ts:22-37`
      Código:
      ```ts
      export function resolveRightInset(chatOpen: boolean, terminalMode: boolean, widthPx: number, browserOpen = false): number {
        if (browserOpen) {
          return widthPx;
        }
        return chatOpen && !terminalMode ? widthPx : 0;
      }
      // ClaudePanelLayoutOptions: readonly browserOpen: boolean;
      // no useEffect: resolveRightInset(chatOpen, terminalMode, widthPx, browserOpen), com browserOpen nas deps.
      ```
      E atualizar o spec existente de `resolveRightInset` (se houver) com o caso `browserOpen`.
- [x] T7.6 Barra e página
      Arquivo: `ClaudePanelActions.tsx`
      Código:
      ```tsx
      import { BROWSER_PANEL_ENABLED, BrowserButton } from '../../browser-preview';
      // props: readonly browserOpen: boolean; readonly onToggleBrowser: () => void;
      // antes do <AgentsButton/>:
      {BROWSER_PANEL_ENABLED ? <BrowserButton open={browserOpen} onToggle={onToggleBrowser} /> : null}
      ```
      Arquivo: `ProjectIdeShellPage.tsx`
      Código:
      ```tsx
      import { BrowserPreviewPanel } from '../../browser-preview';
      const [browserOpen, setBrowserOpen] = useState(false);
      // useClaudePanelLayout({ ..., browserOpen })
      // <ClaudePanelActions ... browserOpen={browserOpen} onToggleBrowser={() => setBrowserOpen((v) => !v)} />
      // perto dos outros painéis:
      {browserOpen ? <BrowserPreviewPanel tabId={controller.activeTab?.id ?? null} widthPx={chatWidthPx} onClose={() => setBrowserOpen(false)} /> : null}
      ```
      Se passar de 250 linhas úteis: mover `browserOpen` para `useShellOverlays` (já guarda estados de painéis).

Critérios de aceite
- [ ] `yarn check:all` verde (FF-01: só o hook usa `window.bentoApi`).
- [ ] Sem Chromium: painel mostra a mensagem de erro do main ("Chromium não encontrado...").
- [ ] Chat desligado (`BENTO_CHAT_ENABLED=false`) não interfere: com o painel aberto o Theia encolhe; fechado, volta.

Verificação da tarefa: `yarn check:all && yarn build`

---

### T8 - Fluxo de ponta a ponta sem janela + documentação
Objetivo: validar o caminho Claude/MCP → navegador da aba → quadros, e documentar.
Regras: C8, C11
Arquivos: `<scratchpad>/poc/e2e-flow.mjs` (criar, fora do repo), `docs/navegador-integrado.md` (criar), `docs/investigacao-navegador-playwright.md` (editar: status), memória (criar)
Depende de: T6, T7

Subtarefas
- [x] T8.1 Reaproveitar o `poc.mjs` da T0 trocando o Chromium avulso pela config gerada pelo Bento: ler `~/.config/bento/mcp/<tab>.json` `[confirmar pasta real de BENTO_MCP_DIR]`, subir o `bento-browser` dali e conferir que os quadros chegam pelo `BrowserPreviewRegistry` (via o teste de integração da T5.3 estendido, sem janela).
- [x] T8.2 Escrever `docs/navegador-integrado.md`: o que é, como ligar/desligar (flags), porta por aba, onde fica o perfil, limites (só assistir, ~5–15 qps, Claude fora do Bento usa o `~/.claude.json`, sessões antigas precisam reiniciar o Claude da aba).
- [x] T8.3 Marcar a investigação como "implementada (Alt. 2)".
- [x] T8.4 Memória do projeto: decisão (Chromium headless por aba, `bento-browser`, porta 39300+portOffset, screencast só leitura).
- [ ] T8.5 (Opcional, só com ok da usuária) e2e `tests/e2e/browser-preview.e2e.spec.ts`: abrir painel, iniciar, ver `img` aparecer. Escrever sem rodar.

Critérios de aceite
- [ ] Fluxo T8.1 imprime quadros > 0 com a página aberta pelo MCP.
- [ ] Doc cobre ligar/desligar e limites.

Verificação da tarefa: `yarn check:all && yarn build && yarn build:ide`

---

## Rastreio (requisito → tarefas)

- Mesmo processo do MCP (navegar, clicar, preencher, esperar, validar): T0 (prova), T6 (MCP oficial com `--cdp-endpoint`).
- Não roubar foco / não mexer mouse e teclado: T3 (`--headless=new`, sem janela), T5.3 (teste sem janela).
- Rodar dentro da IDE, ao vivo: T4 (screencast), T5 (registro/IPC), T7 (painel).
- Execução independente enquanto você usa a IDE: T3/T5 (processo separado no main), T7 (painel só assiste).
- Sessões independentes (cookies, armazenamento): D1 + T3 (perfil por aba) + T5.1.
- Controle: iniciar/acompanhar/parar: T5.2 (IPC), T7.2 (botões), T5.7 (fechar aba), T5.6 (fechar app).
- Desempenho: screencast só com painel aberto (T7.1 `watch/unwatch`), navegador só com Claude/iniciar (D2).
- Confiabilidade em fluxos longos: T0 (L1–L3), T4.2 (fila de troca de página, ack de quadros), T5.3.
- Compatibilidade com o MCP atual: nome separado `bento-browser` (D4), `~/.claude.json` intocado.
- Reversão: D6 (flags em T5.5 e T7.4).

## Resultado da T0 (2026-12-09, sem janela)

Script: `/tmp/claude-1000/s/797099385773/scratchpad/poc/poc.mjs` (fora do repo). MCP: Playwright 1.66.0-alpha (via `npx @playwright/mcp@latest`), Chromium 1255 `--headless=new`.

- [x] L1 (duas conexões CDP convivem): o screencast do "Bento" e o MCP agiram juntos no mesmo Chromium; navegar, snapshot, clicar e `browser_evaluate` funcionaram (título virou "clicou").
- [x] L3 (transmite a página certa): quadros salvos mostram o botão e, depois do clique do MCP, a página vermelha (`frames/f002.jpg` → `f003.jpg`).
- [x] L2a: o MCP sai sem fechar o navegador ("vivo após MCP sair: sim").
- [x] L2b: com o MCP aberto, parar e iniciar o Chromium na mesma porta → `browser_navigate` seguinte funcionou (reconecta). Confirma D3 (porta fixa por aba).
- [x] L4: Electron do projeto (`ELECTRON_RUN_AS_NODE`) tem `WebSocket` e `fetch` globais, Node 22.16.0. Sem dependência nova.

Achados que mudaram o plano
- Matar só o processo principal do Chromium deixa os renderers órfãos. T3.3 agora usa `detached: true` + `process.kill(-pid)` (grupo). Com isso: nenhum órfão.
- Nesta versão do MCP, `browser_click` recebe `target` (ref do snapshot), não `ref`. Não afeta o Bento (quem chama é o Claude, que lê o schema), só scripts de teste.
- O screencast só manda quadro quando a página repinta (página parada = 0 quadros): custo baixo com o painel aberto.


## Execução: divergências do plano
- Preload: a ponte do navegador foi para `preload/browserPreviewBridge.ts` (mais limpo que inline).
- Wiring: `buildBrowserPreview` é chamado dentro de `buildClaudeTerminal` (o `MainContainer` estava no limite de linhas); `MainContainer` só guarda a janela, registra o IPC e libera a aba. Duas construções do `MainContainer` foram só reformatadas em uma linha para caber.
- Estado do painel (`browserOpen`) ficou em `useShellOverlays`; `chatSlotHidden` em `useClaudePanelLayout` (complexidade do `ProjectIdeShellPage`).
- Painel vira filho do layout (como o chat), não `fixed`.
- Revisão achou: `stopAll` assíncrono no fechamento do app deixaria Chromium órfão (grupo próprio). Adicionado `killAllNow()` síncrono + teste.
- Teste de fluxo completo `BrowserMcpFlow.integration.spec.ts` (com `BENTO_MCP_FLOW=1`), no lugar do script da T8.1.

## Validação final
- Passada 1 (mecânica): `yarn check:all` verde (unit + fitness), `yarn build` e `yarn build:ide` sem erro.
- Passada 2 (requisitos): integração real sem janela: sobe, transmite página aberta por outro cliente, para limpando perfil, porta ocupada com erro claro, fechamento do app mata na hora; fluxo completo config da aba → MCP → clique → título "ok" → quadros com a URL. Nenhum Chromium/MCP órfão após os testes. Visual do painel não visto (sem janela).
- Passada 3 (revisão/regras): C1–C11 conferidas pelo lint/fitness; config 0600, perfis 0700, CDP só em 127.0.0.1; sem dependência nova; binário do Claude intocado.
