# Plano: ciclo de vida das abas (memória e processos)

Fluxo `/dev-workflow`. Fases 1 a 6 feitas em 2026-12-10; fases 7 e 8 a executar.
A Heloysa aprovou seguir direto até o fim, sem abrir janela (R23).

## Fase 1: pedido

Ao fechar uma aba, tudo o que é só dela precisa ser encerrado: sessão do Claude, MCPs e Chromium.
Também é preciso limpar o que ficou órfão, encerrar o Claude parado de abas hibernadas (retomando
depois com `--continue`), cortar processos por sessão e ligar o Chromium só sob demanda.

Decisões dela:
- Limpeza automática de órfãos ao abrir o Bento.
- Claude parado em aba hibernada é encerrado e retomado com `--continue`.
- Seguir todas as fases.

Fora do escopo: mudar `~/.claude*` (R19); fechar sessões tmux no fechamento do app (elas sobrevivem de propósito para manter a conversa).

## Fase 2: pesquisa (fatos)

- `ClaudeTerminalLauncher.ts:69`: o Claude roda na sessão tmux `<aba>_claude` (`CLAUDE_SESSION_SUFFIX`, linha 12). Ao sair do claude, a sessão vira shell (`exec $SHELL -l`, linha 83).
- `core-domain/.../CloseTaskTabUseCase.ts`: chama `terminalGateway.killSession(targetTab.tmuxSessionName)` e só isso. Não encerra `<aba>_claude`.
- `ReleaseProjectTabsUseCase` (remover projeto do workspace) usa `CloseTaskTabUseCase`, então herda o defeito.
- `TmuxCliSessionAdapter.killSession` (linhas 86-92): só `tmux kill-session`. Processo que ignora SIGHUP, ou filho de MCP, sobrevive.
- `MainContainer.ts:98`: `releaseTab` só faz `browserPreview.registry.remove(tabId)` (Chromium).
- `buildClaudeTerminal.ts` (`prepareMcpConfig`): chama `browser.ensure(tabId)` ao abrir o Claude, então o Chromium sobe mesmo sem uso.
- `IdeMcpRuntime.ts:18`: `browserMcpServer` usa `npx -y @playwright/mcp@latest`, ou seja, 3 processos (npm, sh e node) mais verificação de rede.
- `HeadlessBrowserProcess.ts`: grupo próprio (`detached`), `killGroup`; porta fixa `39300+portOffset`.
- `TmuxAgentProbe.ts`: lê `session_activity`, `pane_title` e a árvore de processos (`ps`). `AgentStatus.ts`: título com spinner braille significa "trabalhando" [suposição já registrada na memória da Central de Agentes].
- `TaskTab.status`: `active | background | hibernated` (LRU de 3 views quentes, `LruViewSlotPolicy`).
- Testes de integração do navegador (`BrowserPreview.integration.spec.ts`): registries criados dentro de `it` param só no fim do `it`. Se um `expect` falhar ou der timeout, o Chromium vaza. Foi isso que deixou o Chromium de 16h (`/tmp/bento-browser-*/tab5`, porta 41240).
- Portas de teste já usadas: offsets 1940, 1950, 1970, 1980 e 1990. Usar 1920 e 1930 nos testes novos (R12).

## Fase 3: causa-raiz (confirmada em 2026-12-10)

1. Sessões `_claude` órfãs: `tmux -S /run/user/1000/bento-tmux/bento.sock ls` mostrou 6 `bento_*_claude` sem a sessão-base nem a aba em `~/.config/bento/tabs.json` (0e41, 1e75, 3459, 82f5, flake 2e9c e 48ee). Causa: `CloseTaskTabUseCase` não encerra `<aba>_claude`.
2. Muitos MCPs: cada Claude sobe `bento-browser` via npx (3 processos), os globais `gitlab-boss` e `gitlab-fpf` (npx) e os do projeto (`playwright`, `serena`). O `playwright` do projeto sobe mesmo bloqueado pelo `--disallowedTools`, que nega as ferramentas mas não impede o processo.
3. Chromium ocioso: sobe no `prepareMcpConfig`, sem uso. Órfão quando o Bento morre à força ou quando um teste falha.

## Fase 4: regras que se aplicam

- C1 R1: `core-domain` puro (a regra "a aba tem as sessões X e Y" e a decisão de hibernar ficam lá, sem processos).
- C2 R5/R31: infra criada só no bootstrap; o IPC chama use case.
- C3 R8/R27: até 250 linhas úteis por arquivo; arquivo acima de 220 linhas não cresce; função até 60 linhas; até 4 parâmetros.
- C4 R11/R12: teste de integração real sem janela (tmux em socket temporário, Chromium `--headless=new`), `portOffset` exclusivo, parar tudo no `afterAll`.
- C5 R14: `listen` só em `'127.0.0.1'` (FF-08 procura a string literal na linha do `.listen(`).
- C6 R15: arquivo de estado 0600, pasta 0700.
- C7 R19: só flags oficiais (`--continue` é oficial); não tocar em `~/.claude*`.
- C8 R33/R34: nomes `XxxUseCase`/`XxxAdapter`, e todo use case, repositório e adaptador tem teste.
- C9 R30: sem export sem uso; atualizar o `index.ts` da feature.
- C10 R25: `yarn check:all`, `yarn build`, `yarn build:ide` e nenhum Chromium de teste órfão no final.

## Fase 5: estratégia

Escolhida: corrigir no domínio o que é regra (sessões da aba, decisão de hibernar) e, na infra, encerrar a árvore de processos. O Chromium sob demanda vira um proxy TCP local na porta fixa da aba.

Descartadas:
- (a) Matar processos por nome (`pkill claude`): pega sessões fora do Bento.
- (b) `--strict-mcp-config` com cópia dos MCPs do usuário, para não subir o `playwright` do projeto e compartilhar MCPs. Exigiria copiar configs com tokens de `~/.claude.json` para arquivos do Bento (R18), e um multiplexador de MCP stdio, que nem todo servidor aguenta. Fica como avaliação documentada para ela decidir, sem implementar.

Reversão: cada tarefa é isolada. O proxy do Chromium (T6) pode ser desligado voltando `prepareMcpConfig` a usar `ensure`.

## Fase 6: tarefas

### T1 - Fechar a aba encerra também a sessão do Claude (domínio)
Regras: C1, C8. Arquivos: `core-domain/src/features/task-tabs/domain/TabSessions.ts` (criar), `CloseTaskTabUseCase.ts`, `index.ts`, `TaskTabUseCases.spec.ts` (editar); `desktop-shell/.../ClaudeTerminalLauncher.ts` e `TmuxAgentProbe.ts` passam a importar o sufixo do core-domain.
- [x] T1.1 Criar `TabSessions.ts`:
```ts
/** Sessão tmux onde roda o Claude Code da aba (a sessão-base é o terminal comum). */
export const CLAUDE_SESSION_SUFFIX = '_claude';

export function claudeSessionName(tabSessionName: string): string {
  return `${tabSessionName}${CLAUDE_SESSION_SUFFIX}`;
}

/** Todas as sessões tmux que pertencem à aba: fechar a aba encerra as duas. */
export function sessionsOfTab(tabSessionName: string): ReadonlyArray<string> {
  return [tabSessionName, claudeSessionName(tabSessionName)];
}

/** Sessão-base de qualquer sessão do Bento (`bento_x_claude` -> `bento_x`). */
export function baseSessionName(sessionName: string): string {
  return sessionName.endsWith(CLAUDE_SESSION_SUFFIX) ? sessionName.slice(0, -CLAUDE_SESSION_SUFFIX.length) : sessionName;
}
```
- [x] T1.2 Em `CloseTaskTabUseCase.execute`, trocar `await this.terminalGateway.killSession(targetTab.tmuxSessionName);` por:
```ts
for (const session of sessionsOfTab(targetTab.tmuxSessionName)) {
  await this.terminalGateway.killSession(session);
}
```
- [x] T1.3 Exportar de `task-tabs/index.ts`: `CLAUDE_SESSION_SUFFIX`, `claudeSessionName`, `sessionsOfTab`, `baseSessionName`. No desktop-shell, `ClaudeTerminalLauncher.ts:12` passa a reexportar o do core-domain (ou trocar os usos para `claudeSessionName`).
- [x] T1.4 Teste em `TaskTabUseCases.spec.ts`: fechar a aba chama `killSession` com `bento_x` e `bento_x_claude`.
Aceite: `yarn test:unit` verde; o teste novo falha sem T1.2.

### T2 - Encerrar a árvore inteira de processos da sessão (infra)
Regras: C4. Arquivo: `TmuxCliSessionAdapter.ts`, mais `processTree.ts` (criar) no mesmo `infrastructure/`.
- [x] T2.1 `processTree.ts`:
```ts
/** Descendentes de `rootPids` a partir da saída de `ps -eo pid=,ppid=`. */
export function descendantsOf(psOutput: string, rootPids: ReadonlyArray<number>): number[] {
  const children = new Map<number, number[]>();
  for (const line of psOutput.split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (pid && ppid) {
      children.set(ppid, [...(children.get(ppid) ?? []), pid]);
    }
  }
  const found: number[] = [];
  const queue = [...rootPids];
  while (queue.length > 0) {
    const current = queue.shift() as number;
    found.push(current);
    queue.push(...(children.get(current) ?? []));
  }
  return found;
}
```
- [x] T2.2 Em `killSession`: antes do `kill-session`, ler `tmux -S <sock> list-panes -s -t <sessão> -F '#{pane_pid}'`, rodar `ps -eo pid=,ppid=` e calcular `descendantsOf`. Depois do `kill-session`, mandar `SIGTERM` aos pids ainda vivos (`process.kill(pid, 0)` para checar), esperar 1,5 s e mandar `SIGKILL` nos que restarem. Ignorar `ESRCH`.
- [x] T2.3 Adicionar `listSessions(): Promise<string[]>` (`tmux ls -F '#{session_name}'`; sem servidor, `[]`) ao adaptador e à interface `TerminalSessionGateway` (para T3).
- [x] T2.4 Teste unitário de `descendantsOf` e integração em `TmuxCliSessionAdapter.integration.spec.ts`: socket temporário (`mkdtemp`); sessão com o comando `sh -c 'nohup sleep 600 >/dev/null 2>&1 & sleep 600'`; `killSession` e conferir que nenhum `sleep` do teste sobrou (guardar os pids antes). `afterAll`: `tmux -S <sock> kill-server` e remover a pasta.
Aceite: integração verde e nenhum `sleep 600` no `ps` após o teste.

### T3 - Limpar sessões órfãs ao abrir o Bento
Regras: C1, C2, C8. Arquivos: `core-domain/.../application/ReapOrphanSessionsUseCase.ts` (criar e testar), `index.ts`, `bootstrap/MainContainer.ts` ou `buildTaskTabs.ts`.
- [x] T3.1 Use case:
```ts
export class ReapOrphanSessionsUseCase {
  public constructor(private readonly repository: TaskTabRepository, private readonly terminal: TerminalSessionGateway) {}

  /** Encerra sessões `bento_*` cujas abas não existem mais; devolve os nomes encerrados. */
  public async execute(): Promise<ReadonlyArray<string>> {
    const tabs = await this.repository.findAll();
    const owned = new Set(tabs.map((tab) => tab.tmuxSessionName));
    const orphans = (await this.terminal.listSessions()).filter(
      (name) => name.startsWith('bento_') && !owned.has(baseSessionName(name))
    );
    for (const name of orphans) {
      await this.terminal.killSession(name);
    }
    return orphans;
  }
}
```
  Conferir se `TaskTabRepository` tem `findAll`. Se não tiver, adicionar ao repositório JSON e ao port, com teste (C8).
- [x] T3.2 No bootstrap, ao montar (depois de `attachWindow` ou no construtor, sem bloquear): `void reap.execute().then((names) => names.length && logger.warn(...))`, sem nomes de conversa no log.
- [x] T3.3 Teste do use case com repositório e gateway em memória: só a órfã é encerrada; sessão `bento_x_claude` de aba existente fica.

### T4 - Chromium órfão na abertura e testes que não vazam
Regras: C4, C5. Arquivos: `browser-preview/infrastructure/OrphanBrowserReaper.ts` (criar), `buildBrowserPreview.ts`, os dois `*.integration.spec.ts` do navegador.
- [x] T4.1 `OrphanBrowserReaper.reap(profileRoot)`: `ps -eo pid=,pgid=,args=`, achar processos com `--user-data-dir=${profileRoot}/`, mandar `SIGKILL` ao grupo (`process.kill(-pgid)`) e depois `fs.rm` das pastas em `profileRoot`. Chamar no `buildBrowserPreview`, antes de qualquer `ensure` (o registry começa vazio, então tudo ali é órfão).
- [x] T4.2 Integração (offset 1930): subir um `HeadlessBrowserProcess` no `profileRoot` temporário, não parar, chamar `reap`, conferir que `fetch(/json/version)` falha e que a pasta sumiu.
- [x] T4.3 Nos specs, guardar todo registry criado num array e chamar `killAllNow()` em todos no `afterAll` (não depender do fim do `it`).

### T5 - Claude parado em aba hibernada: encerrar e retomar com `--continue`
Regras: C1, C6, C7, C8. Arquivos: `core-domain/src/features/agents/domain/IdleClaudePolicy.ts` (criar e testar), `desktop-shell/.../task-tabs/infrastructure/ClaudeHibernation.ts` (criar), `ClaudeTerminalLauncher.ts` (`buildClaudeCommand` aceita `resume`), `buildClaudeTerminal.ts`.
- [x] T5.1 Política pura:
```ts
export const IDLE_CLAUDE_LIMIT_SEC = 2 * 60 * 60;

export interface IdleCandidate {
  readonly tabSessionName: string;
  readonly tabStatus: 'active' | 'background' | 'hibernated';
  readonly probe: AgentProbe;
}

/** Encerra só Claude de aba hibernada, rodando, sem spinner de trabalho e parado há mais do limite. */
export function claudeSessionsToHibernate(candidates: ReadonlyArray<IdleCandidate>, nowSec: number): string[] {
  return candidates
    .filter(({ tabStatus, probe }) =>
      tabStatus === 'hibernated' &&
      probe.claudeRunning &&
      !/^[⠀-⣿]/u.test(probe.paneTitle) &&
      probe.lastActivityEpochSec > 0 &&
      nowSec - probe.lastActivityEpochSec >= IDLE_CLAUDE_LIMIT_SEC)
    .map(({ tabSessionName }) => tabSessionName);
}
```
- [x] T5.2 `ClaudeHibernation` (infra): a cada 10 min (`setInterval` com `unref()`), lê as abas (`taskTabRepo.findAll`), roda `TmuxAgentProbe.probeAll` e a política, encerra `claudeSessionName(x)` com `killSession` (árvore inteira, T2) e marca `x` em `~/.config/bento/claude-resume.json` (0600, pasta 0700). Expõe `takeResume(tabSessionName): Promise<boolean>`, que lê e remove a marca.
- [x] T5.3 `ClaudeTerminalLauncher.prepare`: se a sessão `_claude` não existe e `takeResume` diz true, montar o comando com `--continue` (flag oficial). `buildClaudeCommand(claudeBin, mcpConfig, settings, cliSettings, resume = false)` coloca `--continue` logo depois do binário.
- [x] T5.4 Testes: política (aba ativa não, trabalhando não, recente não, hibernada parada há 3h sim); `buildClaudeCommand` com `resume` gera `'--continue'`; `ClaudeHibernation` com fakes (probe, gateway e arquivo em pasta temporária).
- [x] T5.5 Parar o timer no `MainContainer.shutdown`.

### T6 - Chromium sob demanda e desligamento por ociosidade
Regras: C3, C4, C5. Arquivos: `browser-preview/infrastructure/LazyCdpProxy.ts` (criar), `HeadlessBrowserProcess.ts` (porta interna 0 e `DevToolsActivePort`), `BrowserPreviewRegistry.ts` (201 linhas: extrair o que crescer), `buildClaudeTerminal.ts`.
- [x] T6.1 `HeadlessBrowserProcess`: aceitar `port: 0` e, nesse caso, ler `${profileDir}/DevToolsActivePort` (1ª linha = porta) no `waitReady`.
- [x] T6.2 `LazyCdpProxy`: `net.createServer` com `listen(port, '127.0.0.1')` na porta fixa da aba. Em cada conexão, `await ensureTarget()` (sobe o Chromium e devolve a porta interna), depois `net.connect` e `pipe` nos dois sentidos. Conta conexões abertas e guarda `lastTrafficAt` (eventos `data`). O Chromium monta o `webSocketDebuggerUrl` a partir do `Host` da requisição, então o WS também passa pelo proxy [suposição: confirmar no teste].
- [x] T6.3 Registry: `reserve(tabId)` abre o proxy e devolve `http://127.0.0.1:<porta fixa>` sem subir o Chromium; `ensure` continua subindo (▶, navegar, assistir). Ociosidade: timer de 1 min; sem tráfego no proxy há 15 min e sem `watch`, `stop(tabId)` (o MCP do Playwright reconecta na próxima chamada; isso já foi visto na feature do navegador). `remove`, `stopAll` e `killAllNow` fecham o proxy também.
- [x] T6.4 `prepareMcpConfig`: trocar `browser.ensure(tabId)` por `browser.reserve(tabId)`.
- [x] T6.5 Integração (offset 1920): `reserve`, conferir que não há Chromium; `fetch(/json/version)` pelo proxy sobe o Chromium e devolve `webSocketDebuggerUrl` com a porta do proxy; abrir CDP por esse ws e criar um target; ociosidade com limite curto injetado (ex.: 300 ms) derruba o Chromium.
- Ajustar `BrowserMcpFlow.integration.spec.ts` (fora do `check:all`) se ele chamar `ensure` antes do MCP.

### T7 - MCP do Playwright sem npx
Regras: C7, C10. Arquivos: `desktop-shell/package.json` (dependência `@playwright/mcp`, versão fixa 0.0.86, a mesma do cache npx), `IdeMcpRuntime.ts`.
- [x] T7.1 `yarn workspace @bento/desktop-shell add @playwright/mcp@0.0.86` (precisa de rede).
- [x] T7.2 `browserMcpServer`: `{ type: 'stdio', command: 'node', args: [require.resolve('@playwright/mcp/cli.js'), '--cdp-endpoint', cdpEndpoint] }`. Conferir o caminho real do bin no `package.json` do pacote (`bin`). Se o main estiver em ESM, usar `createRequire(import.meta.url)`. Manter o `externalizeDepsPlugin` (dependência fica em `node_modules`).
- [x] T7.3 Atualizar `IdeMcp.spec.ts` (que deve conferir o comando) e `docs/navegador-integrado.md`.

### T8 - Docs e memória
- [x] `docs/navegador-integrado.md`: Chromium sob demanda e ociosidade. Doc nova curta `docs/ciclo-de-vida-das-abas.md`: o que fecha junto com a aba, a limpeza na abertura, a hibernação do Claude (2h, `--continue`) e a avaliação de MCP compartilhado (por que não foi feito: R18/R19, e o que precisaria dela).
- [x] Memória: atualizar `bento-navegador-integrado.md` e criar `bento-ciclo-de-vida.md`.

## Rastreio
- Fechar a aba encerra Claude e MCPs: T1, T2.
- Sessões presas por horas: T3 (órfãs) e T5 (paradas).
- MCPs multiplicados: T7 (menos processos por aba); compartilhamento avaliado em T8 (bloqueado por R18/R19).
- Chromium: T4 (órfãos e testes) e T6 (sob demanda e ociosidade).
- Sem janela: todos os testes são unitários ou de integração headless/tmux.

## Fase 7: desvios do plano (executado em 2026-12-10)
- T1: só `claudeSessionName` sai do `index.ts` do core-domain (os outros helpers são usados só dentro dele). O teste do T1.4 trocou a asserção existente (`toEqual([aba, aba_claude])`) em vez de criar outro `it`; confirmado que falha sem o T1.2.
- T2: `terminateProcesses` também foi para `processTree.ts`. A integração ficou no `TmuxCliSessionAdapter.spec.ts` que já era de tmux real (não num arquivo novo); falha sem o T2.2 (conferido).
- T3: `findAll` entrou no port, no repositório JSON e nos testes. A limpeza roda em `buildTaskTabs` (só a contagem vai para o log).
- T4: o `OrphanBrowserReaper` exporta `reapOrphanBrowsers`; o registry espera a limpeza pelo `findBinary` (o reaper pegaria o Chromium novo se rodassem juntos).
- T5: `buildClaudeCommand` passou a receber `{ cliSettings, resume }` (limite de 4 parâmetros). Com `resume`, o comando é `claude --continue … || claude …`: sem conversa para continuar, abre uma nova em vez de cair no shell.
- T6: o registry ficou em 214 linhas úteis (abaixo de 220, já com o `starting` da fase 8), sem extração. A suposição do `Host` foi confirmada no teste. Dois testes do `BrowserPreview.integration.spec.ts` já eram instáveis no HEAD (viewport lido antes do renderer aplicar o tamanho; 4 s para o 1º quadro). Conferido rodando o original 8 vezes (falhou nas 8). O teste agora espera o viewport (até 2 s) e o quadro (até 10 s): 8/8 verdes.
- T7: o `yarn add` deixou o `node_modules` incompleto (sumiu o vitest); `yarn install --frozen-lockfile` restaurou. Só `package.json` e `yarn.lock` mudaram.

## Fase 8: 3 passadas (2026-12-10)

Rodada 1
- Passada 1 falhou no `check:all`:
  - FF-16: construtor do `MainContainer` com 62 linhas e `buildClaudeTerminal` com 66. Corrigido: o `prepareMcpConfig` virou `mcpConfigPreparer`, a hibernação inicia em `attachWindow`, e uma chamada multilinha foi juntada.
  - FF-16 (arquivo grande): `ProjectIdeShellPage.tsx` com 231 linhas úteis. A violação já existia no commit inicial; nenhuma mudança desta tarefa tocou no arquivo. Corrigido sem mudar comportamento: a interface de props foi para `ProjectIdeShellPageProps.ts` e um import multilinha foi juntado (218 linhas).
  - FF-06: esperava 1 `killSession` ao fechar a aba. A regra nova encerra 2 sessões; o teste foi atualizado com o motivo. Os stubs dos fitness ganharam `findAll` e `listSessions`.
  - Pastas `/tmp/bento-flow-*`: o `BrowserMcpFlow` criava a pasta mesmo desligado (bug antigo). Agora só cria quando liga; as pastas que sobraram foram apagadas.
- Passada 3 achou um defeito: com o proxy, `ensure` pode ser chamado em paralelo e subir um Chromium fora do controle do registry. Corrigido com `starting` (uma subida por vez). O teste novo falha sem a correção (conferido) e passa com ela (3/3). Os Chromium que esse experimento deixou foram encerrados.

Rodada final (sem mudanças entre as passadas)
- Passada 1 ok:
  - `yarn check:all` com exit 0: 282 unitários/integração e 37 fitness.
  - `yarn build` e `yarn build:ide` com exit 0.
  - O bundle do main resolve `@playwright/mcp/package.json`.
  - Integrações do navegador e do tmux: 25 verdes, com `BENTO_MCP_FLOW=1`.
- Passada 2 ok:
  - Fechar a aba encerra as duas sessões: `TaskTabUseCases.spec`, FF-06.
  - A árvore de processos morre, inclusive com `nohup`: `TmuxCliSessionAdapter.spec`, que falha sem o T2.2.
  - Órfãos na abertura: `ReapOrphanSessionsUseCase` (só `bento_*` sem aba) e `OrphanBrowserReaper` (Chromium real).
  - Hibernação: política, marca 0600/0700, retomada única e `--continue` com volta para um Claude novo.
  - Chromium sob demanda: reservar não sobe; a 1ª conexão sobe; o WebSocket passa pelo proxy; ocioso, para; volta na próxima conexão.
  - MCP do navegador sem npx: `IdeMcp.spec` e o fluxo MCP real pelo proxy.
  - Bordas: `tabs.json` quebrado faz a limpeza falhar sem matar nada (só loga); marca quebrada conta como sem marca; porta ocupada abre o Claude sem navegador.
- Passada 3 ok:
  - C1: a regra das sessões e a política de hibernar ficam no core-domain, puras.
  - C2: tudo é montado no bootstrap.
  - C3: o registry tem 214 linhas úteis; as funções estão dentro dos limites.
  - C4: socket tmux temporário, Chromium headless, offsets 1920/1930 e `afterAll` matando tudo.
  - C5: `listen(…, '127.0.0.1')`.
  - C6: 0600/0700.
  - C7: só `--continue`.
  - C8: todos os adaptadores novos têm teste.
  - C9: exports só onde são usados.
  - C10: `ps` sem Chromium, `sleep` ou tmux de teste; `/tmp` sem pastas `bento-*`.
  - Sem segredo nem dado pessoal no diff; no log de sessões órfãs vai só a contagem.
  - Todo `killSession` passa pelo adaptador que mata a árvore (inclui o ↺ do Claude).
