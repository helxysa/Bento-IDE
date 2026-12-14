# Investigação: navegador integrado à IDE para o Playwright

Status: **implementado (Alternativa 2)** em 2026-12-09; ver `docs/navegador-integrado.md` e `planos/PLANO-navegador-integrado.md`.
Legenda: fato verificado (com fonte) / `[suposição]` = não confirmado, precisa de prova antes de implementar.

## 1. Diagnóstico: como o Playwright funciona hoje

Há dois usos diferentes de Playwright, e só um deles é o problema.

**A. MCP do Playwright usado pelo Claude (o problema relatado)**
- Configurado por projeto em `~/.claude.json` (não no Bento): `npx -y @playwright/mcp@latest --browser chromium`, transporte stdio. Versões no cache do npx: 0.0.83 e 0.0.86.
- Sem `--headless`, então ele abre um Chromium **com janela** (headed) a cada sessão.
- O Bento não participa: o MCP é um processo filho do `claude`, que abre um Chromium próprio, fora da IDE.
- O Claude CLI dentro do Bento recebe só o MCP `bento-ide` (via `--mcp-config`, `ClaudeTerminalLauncher.ts:65-68`); o MCP do Playwright entra pela config do usuário/projeto, não pelo Bento.
- Uma das configs (projeto FLAKE-IA) usa `--extension` com um token em texto puro dentro do `~/.claude.json`. Vale mover para variável de ambiente fora do arquivo.

**B. Testes e2e do próprio Bento** (`tests/e2e/*.e2e.spec.ts`, `playwright.config.ts`)
- Usam `_electron.launch`: sobem o app Electron inteiro, com janela. É o caso que hoje te atrapalha quando eu rodo e2e.
- Não usam o MCP. Ficam fora do escopo principal, mas a seção 7 tem uma nota.

**Ambiente**: Wayland + COSMIC (`XDG_SESSION_TYPE=wayland`), Electron 35, `@playwright/test` 1.52+ (CLI 1.65.2), Chromium e `chromium_headless_shell` já baixados em `~/.cache/ms-playwright`.

**Sobre o mouse**: o Playwright não move o cursor físico. Ele envia eventos sintéticos pelo CDP (`Input.dispatchMouseEvent`) direto para a página; no Wayland, inclusive, um app nem consegue mover o cursor do sistema. O que você sente como "o mouse volta para o navegador" é, com alta probabilidade, **a janela nova pegando foco e subindo na frente** (cada `browser_navigate`/nova aba pode abrir ou ativar janela), e o teclado passando a ir para ela. `[suposição forte; confirmar observando: o cursor não se mexe, mas o foco muda]`. Isso é importante: o problema é **ter janela**, não "controle do mouse". Sem janela, a interferência some.

## 2. O que a IDE já tem que pode ser aproveitado

- **WebContentsView** gerenciada por um pool (`main/features/task-tabs/infrastructure/LruWebContentsViewPool.ts:55`): o Bento já embute páginas web (o Theia de cada aba) dentro da janela, com bounds, visibilidade e inset lateral. Um painel de navegador seria mais uma view nesse padrão.
- **Servidor MCP próprio** (`main/features/ide-mcp/`, HTTP, ferramentas registradas em `application/tools/`, config gerada por aba em `IdeMcpRuntime.ts:16`): dá para expor ferramentas novas (ex.: "abrir preview", "status do navegador") sem tocar no binário do Claude.
- **Injeção de config MCP por aba** (`ClaudeTerminalLauncher.ts:65-68`): o Bento já monta o `--mcp-config` de cada sessão; dá para incluir ali um servidor Playwright configurado do jeito certo (headless + endpoint), com escopo por aba.
- **Padrão de overlay** (`useShellOverlays`, `hideViews`): já resolve o conflito de views nativas por cima do renderer; um painel de navegador entra nesse mesmo cuidado.
- Não existe hoje nenhum navegador/preview no Bento (nem mini-browser do Theia instalado).

## 3. Alternativas

**Alt. 0: MCP do Playwright em headless (só configuração)**
Adicionar `--headless` (e `--isolated` para não reaproveitar perfil) nos args do MCP. Sem janela, sem foco roubado.
- Visualização: nenhuma ao vivo; só `browser_take_screenshot`/`browser_snapshot` sob demanda e, se quiser, vídeo/trace salvos em arquivo (`--save-video`, `--save-trace` existem nas versões recentes `[confirmar nas 0.0.8x]`).
- Resolve 100% da interferência hoje, custo de minutos. Não atende "acompanhar dentro da IDE".

**Alt. 1: Electron como navegador controlado (WebContentsView + `--remote-debugging-port` + `--cdp-endpoint`)**
O Bento sobe com `app.commandLine.appendSwitch('remote-debugging-port', ...)`, cria uma WebContentsView "Navegador" e o MCP do Playwright conecta com `--cdp-endpoint http://127.0.0.1:<porta>`.
- Prós: a página aparece de verdade na IDE, sem streaming.
- Contras sérios:
  - O endpoint de depuração do Electron expõe **todos** os webContents (renderer do Bento, cada Theia). O Playwright vê e pode agir na própria IDE. Isolar isso exige filtrar alvos, o que o MCP não faz.
  - Contextos isolados (`browser.newContext()`) não funcionam bem sobre Electron via CDP `[suposição; histórico conhecido do Playwright]`, e o MCP usa isso no modo `--isolated`. Cookies/armazenamento ficariam no perfil do Electron, misturados com o do app.
  - Porta de depuração aberta no app principal é superfície de ataque (qualquer processo local controla a IDE).
  - A view é renderizada visível: se a aba estiver escondida, timers e rAF podem ser estrangulados (`backgroundThrottling`), afetando testes longos `[suposição]`.

**Alt. 2: Chromium headless separado + transmissão ao vivo para um painel da IDE (recomendada)**
O Bento lança (ou reaproveita) um Chromium headless próprio com `--remote-debugging-port=0` e perfil temporário, e:
- o MCP do Playwright do Claude conecta nele com `--cdp-endpoint` (o Bento injeta isso no `--mcp-config` da aba);
- o Bento abre uma conexão CDP paralela só de leitura e usa `Page.startScreencast` para receber os quadros (JPEG) da aba ativa e mostrar num painel "Navegador" (imagem/canvas no renderer, ou uma WebContentsView simples).
- Prós: nenhuma janela, foco nunca é roubado; o navegador é isolado do Electron (processo, perfil, cookies); Playwright e MCP funcionam como hoje (é um Chromium comum, `newContext` e `--isolated` funcionam); visualização ao vivo; o Bento controla vida e morte do processo (iniciar/parar/matar).
- Contras: screencast é ~5–15 qps com JPEG, bom para acompanhar, não para assistir vídeo; o painel é "TV" (interação manual do usuário exigiria encaminhar eventos de mouse/teclado via CDP, opcional); duas conexões CDP no mesmo alvo exigem cuidado (o Bento só lê; não manda input).

**Alt. 3: Headless puro + vídeo/trace depois**
`--headless --save-video` e abrir o vídeo ou o Trace Viewer (`npx playwright show-trace`) após a execução, num painel.
- Simples e confiável, mas não é tempo real.

**Alt. 4: Display virtual (Xvfb / compositor aninhado) com o navegador headed lá dentro**
- Não rouba foco da sua sessão, mas no Wayland/COSMIC é frágil (precisa XWayland ou compositor aninhado), e para ver ao vivo ainda precisaria de captura/VNC. Mais peças que a Alt. 2 sem ganho. Descartada.

**Alt. 5: Extensão do Playwright MCP (`--extension`) no seu Chrome**
- Usa seu navegador real logado. Continua sendo uma janela visível sua, com foco e abas na sua sessão. Não atende o objetivo.

## 4. Comparação

**Complexidade**
- Alt. 0: mínima (config). Alt. 3: baixa. Alt. 2: média. Alt. 1: média, mas com problemas difíceis de contornar (isolamento). Alt. 4: alta.

**Compatibilidade com Playwright/MCP**
- Alt. 0, 2 e 3: total (Chromium comum; o MCP só ganha `--headless` ou `--cdp-endpoint`, flags oficiais).
- Alt. 1: parcial (contextos isolados e alvos misturados com a IDE).

**Elimina interferência em mouse/teclado/foco**
- Alt. 0, 2, 3 e 4: sim. Alt. 1: sim para foco, mas o Playwright passa a enxergar a própria IDE. Alt. 5: não.

**Visualização em tempo real**
- Alt. 2: sim (screencast). Alt. 1: sim (nativa). Alt. 0 e 3: não (screenshot sob demanda / vídeo depois).

**Recursos**
- Alt. 0/3: um Chromium headless (mais leve que headed). Alt. 2: o mesmo + decodificar JPEG só enquanto o painel estiver aberto (o screencast deve parar com o painel fechado). Alt. 1: reaproveita o Electron, mas pesa o app principal.

**Manutenção e arquitetura**
- Alt. 2: feature nova isolada (`browser-preview` no main + painel no renderer), conversa só por CDP, padrão já usado (views, MCP por aba). Alt. 1: mexe no processo principal e na segurança do app inteiro.

**Melhor relação viabilidade × experiência × custo**: Alt. 0 agora + Alt. 2 como feature.

## 5. Arquitetura sugerida (Alt. 2)

Processo principal (Electron main), nova feature `main/features/browser-preview/`:
- `HeadlessBrowserProcess`: lança o Chromium do cache do Playwright (`chromium_headless_shell` ou `chromium --headless=new`) com `--remote-debugging-port=0`, `--user-data-dir=<tmp por sessão>`, só em `127.0.0.1`; lê a porta de `DevToolsActivePort`; mata no fechamento da aba/app.
- `BrowserPreviewRegistry`: um navegador por aba do Bento (ou um global com contexto por aba, ver riscos), mapeando `tabId → endpoint`.
- `ScreencastSession`: cliente CDP (WebSocket) que segue o alvo ativo (`Target.setDiscoverTargets`), chama `Page.startScreencast` com tamanho do painel e repassa quadros ao renderer por IPC; `Page.screencastFrameAck` a cada quadro; para quando o painel fecha.
- Integração com o launcher: `prepareMcpConfig` passa a incluir o servidor `playwright` com `--cdp-endpoint <endpoint da aba>`, substituindo o do `~/.claude.json` dentro do Bento `[confirmar precedência quando o mesmo nome existe nas duas configs]`.
- Ferramentas no MCP `bento-ide` (opcional): `preview_status`, `preview_stop`.

Renderer, nova feature `renderer/features/browser-preview/`:
- Painel "Navegador" (ao lado do terminal/Claude, ou aba própria) com: imagem ao vivo, URL atual, indicador "Playwright controlando", botões iniciar / pausar visualização / parar navegador.
- Hook `useBrowserPreview(tabId)` com IPC zod (`IpcResponse`), sem `window.bentoApi` em componente (regras do repo).

core-domain: estados e regras puras (`PreviewState`: parado, iniciando, rodando, erro), sem fs/electron.

## 6. Fluxo proposto

1. Você abre o Claude CLI numa aba. O Bento sobe o Chromium headless da aba (sob demanda, no primeiro uso, ou já ao abrir) e injeta `--cdp-endpoint` no MCP do Playwright daquela sessão.
2. O Claude chama `browser_navigate`, `browser_click` etc. O MCP conecta no Chromium headless; nada aparece na tela do sistema e nada pega foco.
3. Se o painel "Navegador" estiver aberto, o Bento recebe quadros do screencast e mostra a página ao vivo, com a URL.
4. Você continua usando a IDE e o computador normalmente.
5. Parar: botão no painel (ou fechar a aba) mata o processo e apaga o perfil temporário. O MCP recebe erro de conexão, e o Claude é informado.

## 7. Componentes a criar ou modificar

Criar
- `main/features/browser-preview/` (processo, registro, screencast, IPC).
- `shared/contracts/browser-preview-ipc.ts` + preload.
- `renderer/features/browser-preview/` (painel, hook).
- `core-domain/src/features/browser-preview/` (estado).
- Testes: unitários do domínio e do parser de `DevToolsActivePort`; integração com Chromium headless real **sem janela** (mesmo estilo do `TmuxAgentProbe.integration.spec.ts`).

Modificar
- `ClaudeTerminalLauncher` / `IdeMcpRuntime`: incluir o servidor `playwright` com `--cdp-endpoint` no `--mcp-config` da aba.
- `MainContainer` + bootstrap (`buildBrowserPreview`).
- Barra de ações (`ClaudePanelActions`): botão do painel.
- `useShellOverlays`: o painel conta como overlay quando sobreposto ao Theia.

Nota sobre os e2e do Bento (uso B): eles precisam do Electron real, que sempre cria janela. Para não atrapalhar, o caminho é rodar sob `xvfb-run` (via XWayland) ou com a janela criada fora da tela/sem foco num modo de teste; é outro trabalho, independente deste.

## 8. Riscos e limitações

- **Duas conexões CDP no mesmo alvo** (MCP + screencast): o CDP permite vários clientes, mas eventos/ack precisam ser isolados por sessão; testar com fluxos longos `[suposição: funciona; validar]`.
- **Qualidade do vídeo**: screencast é JPEG por quadro, ~5–15 qps; páginas com muita animação ficam "picotadas". Aceitável para acompanhar teste.
- **Precedência de config MCP**: se o `~/.claude.json` do projeto também define `playwright`, pode haver dois servidores ou conflito de nome. Precisa de prova.
- **`--cdp-endpoint` e `--isolated`**: conectar num navegador existente muda como o MCP cria contextos; confirmar que ele abre contexto próprio e não fecha o navegador do Bento ao terminar `[confirmar na 0.0.8x]`.
- **Versão do Chromium**: usar o binário do cache do Playwright amarra a versão a ele; se o cache for limpo (ex.: skill de manutenção), o Bento precisa avisar ou baixar.
- **Recursos**: um Chromium por aba pode pesar com muitas abas; alternativa é um processo global com um `BrowserContext` por aba (mais leve, isolamento um pouco menor).
- **Segurança**: porta CDP só em `127.0.0.1`, porta aleatória e processo do próprio usuário; qualquer processo local do mesmo usuário ainda consegue conectar (igual ao Playwright de hoje).
- **Interação manual** no painel (você clicar na página) não vem de graça: exige encaminhar input via CDP e pode atrapalhar o teste em andamento. Sugiro começar só com visualização.
- **Não validado**: nada disso foi rodado; sem janela aberta, conforme combinado.

## 9. Complexidade estimada

- Alt. 0 (headless na config): minutos. Zero código.
- Alt. 2 MVP (processo headless por aba + injeção no `--mcp-config` + painel com screencast + parar): média, ~3–5 dias de trabalho focado, a maior parte em ciclo de vida do processo e no screencast.
- Extras (interação manual, vídeo/trace por execução, um navegador global com contextos): +2–4 dias.

## 10. Recomendação

Viável, e vale a pena em duas etapas:
1. **Agora, sem código**: adicionar `--headless` (e `--isolated`) aos args do MCP do Playwright nos projetos. Isso já elimina a janela e o foco roubado; você perde só a visão ao vivo (fica screenshot sob demanda).
2. **Depois, a feature**: Alt. 2, Chromium headless gerenciado pelo Bento + screencast num painel "Navegador", ligado ao Claude da aba via `--cdp-endpoint`. Antes de começar, uma prova de conceito curta (sem UI) para confirmar os três pontos marcados como suposição: duas conexões CDP simultâneas, comportamento do MCP com `--cdp-endpoint`, e precedência da config MCP.

Não recomendo embutir o navegador no próprio Electron (Alt. 1): o endpoint de depuração exporia a IDE inteira ao Playwright e quebra o isolamento de sessão.
