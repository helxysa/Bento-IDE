# Constitution do Bento IDE

Fonte única das regras do projeto. Regra que dá para checar vira teste de fitness (`tests/fitness`) ou regra do ESLint; aqui fica a lista com quem garante cada uma. Mudou uma regra? Mude o teste junto.

Rodar tudo: `yarn check:all` (typecheck + lint + unitários + fitness).

## Arquitetura
- R1 `core-domain` é puro: sem Electron, React, Theia, fs, path, child_process. → FF-01 + ESLint `no-restricted-imports`
- R2 renderer nunca importa `electron`, `main/` ou `infrastructure/`. → FF-01
- R3 componente `.tsx` não chama `window.bentoApi`; só hooks em `hooks/`. → FF-01
- R4 uma feature só importa outra pelo `index.ts`. → FF-02
- R5 camadas no main: regra em `core-domain` (domain/application), adaptador em `infrastructure/`, IPC em `ipc/`, montagem em `bootstrap/`. IPC chama use case, não repositório (lista legada só diminui). → FF-13
- R6 helpers comuns do main (`respond`, `isFileNotFound`) vivem só em `main/shared/`. → FF-12
- R7 os dois preloads (janela e view do Theia) não compartilham módulos: preload com sandbox não carrega chunk. → FF-14

## Qualidade
- R8 até 250 linhas úteis por arquivo e complexidade ≤ 10 por função. → ESLint `max-lines`/`complexity` + FF-03
- R9 sem `any`; `exactOptionalPropertyTypes` ligado. → ESLint + FF-03 + tsconfig
- R10 sem `console.log/debug/info`, `debugger`, `@ts-ignore`, `@ts-nocheck`; `eslint-disable` só `-next-line react-hooks/exhaustive-deps`. → FF-11
- R11 feature nova vem com teste: unitário para regra e adaptador; integração real sem janela (Chromium `--headless=new`, tmux em socket temporário) para processo externo. → revisão
- R12 testes de integração com porta fixa usam um `portOffset` exclusivo e param o que subiram. → revisão
- R27 função com até 60 linhas (componente `.tsx` até 120), até 4 parâmetros e até 3 níveis de `if`/`for`; arquivo acima de 220 linhas não pode crescer. → FF-16
- R28 sem bloco de 8 linhas copiado entre arquivos. → FF-17
- R29 cores só da paleta do `docs/system-design.md`. → FF-18
- R30 sem arquivo órfão, export sem uso, código comentado nem TODO sem dono. → FF-19
- R31 infraestrutura só é criada no bootstrap (dependências chegam prontas). → FF-20
- R32 camadas na direção certa e nenhum import circular. → FF-21
- R33 nomes de use case, repositório e adaptador seguem o padrão. → FF-22
- R34 todo use case, repositório e adaptador tem teste. → FF-23
- R35 biblioteca pesada do renderer (Excalidraw) só entra por `import()` dinâmico, para não pesar a abertura do app; estático só `import type` e CSS. → FF-24
- R36 janela e view do Electron: `contextIsolation`, `sandbox` e sem `nodeIntegration`; `plugins` só na view do Theia (visualizador de PDF do Chromium); `webviewTag` nunca. → FF-25
- R37 botão pequeno da Revisão (`h-4`/`h-5`/`h-6`) tem área de clique de ~32 px (`HIT_AREA_*`, sem crescer o visual) e foco por teclado visível (`FOCUS_RING`). → FF-26
- Listas que só diminuem (`tests/fitness/baselines`): violação nova falha, e item corrigido também falha até sair da lista (`ratchet.ts`).

## Segurança e privacidade
- R13 todo IPC recebe `payload: unknown` e valida com zod antes de usar; responde `IpcResponse<T>`. → FF-07
- R14 nada escuta fora da máquina: `listen` e porta de depuração só em `127.0.0.1`. → FF-08
- R15 config, cofre e identidade do MCP: arquivo 0600, pasta 0700. → FF-09
- R16 sem segredo, token fixo ou e-mail pessoal no código. → FF-10
- R17 contas: OAuth isola `CLAUDE_CONFIG_DIR` e remove `ANTHROPIC_API_KEY`; snapshot nunca leva segredo. → FF-04
- R18 credencial, conteúdo de conversa e URL visitada não trafegam pelo IPC nem vão para log. → revisão
- R19 Claude Code só com flags oficiais do CLI; binário nunca modificado; nada fora do Bento muda (`~/.claude*` intocado). → revisão
- R39 processo Node filho (Theia, MCP) roda por `resolveNodeRuntime()`: no AppImage o Node é o próprio Electron; nunca `'node'` fixo. → FF-28; Electron em versão exata e Theia em `resources/theia/lib`. → FF-29
- R40 MCP do IDE: abrir/destacar aceita a pasta vinculada inteira (worktrees vizinhas, raiz) e diz a origem (checkout e branch); escrever só na pasta da aba; arquivo de fora nunca vira pasta do workspace do Theia. → FF-30
- R41 lista "Modificados": fora da pasta da aba entra só o que o Claude daquela aba citou (Write/Edit ou caminho no comando), nunca pela data nem varrendo worktrees; da worktree citada entra só o que mudou depois da citação (pendente pela data, commits dele); só ler não põe nada na lista. O registro guarda só caminhos que existem, nunca comando, URL ou credencial. → FF-31
- R42 tela Recursos e ferramenta `list_environment_resources`: Docker só pelo `DockerCliResourcesAdapter`, com lista fechada (`ps`, `inspect`, `stats --no-stream`, `system df`, `volume ls/inspect`, `image ls`, `events`, `start`, `stop`, `volume rm`), por `execFile`/`spawn` sem shell e nome validado; nada remove container ou imagem nem roda algo dentro de container. Ações só pela tela (ligar/desligar o mesmo container, apagar volume livre, apagar worktree sem aba e que não é a raiz, só por `git worktree remove` e sem apagar a branch), sempre com o alvo conferido no main contra o projeto da aba; destrutivas com confirmação. `docker events` e `du` só com a tela aberta. A ferramenta da IA só lê e nunca impede criar container. → FF-32
- R43 extensões VS Code do editor: só a lista fixa embutida (Volar 2 sem modo híbrido, TypeScript, Prettier e gramáticas de TS/JS/HTML/CSS/SCSS/XML; o TypeScript também vai em `extensions/node_modules/typescript`, onde o Volar procura), do Open VSX com versão exata, baixada no `yarn build:ide` e levada em `resources/theia/plugins`; nada se instala em tempo de uso. A pergunta de confiança na pasta (Workspace Trust) fica desligada por padrão: a pasta é do projeto, que o Claude da aba já roda. → FF-33 + teste de `preferences/preferenceDefaults`
- R45 gravação de fluxos: o bento-browser sobe com `--caps devtools` (vídeo e marcações do Playwright) e grava em `<aba>/.bento/gravacoes`, que um `.gitignore` próprio deixa fora do git (worktree não fica "com alterações"). `convert_video_to_gif`, `finish_recording` (vídeo mais novo → GIF e, com passos, o fluxo no Quadro), `draw_flow_on_board` e `write_on_board` (MCP do IDE; o último recebe só texto e o Bento monta caixas e setas) só leem e escrevem na pasta da aba; o fluxo só acrescenta ao Quadro do workspace da aba, nunca muda nem apaga o que já existe. → FF-30 + testes de `RecordingTools`, `BoardTextOutline` e `AddFlowToBoardUseCase`
- R46 arquivo aberto pelo usuário ou pela lista "Modificados" passa pelo `OpenerService`, como no explorador: imagem e PDF no visualizador, Markdown renderizado; o editor de texto direto só onde o texto é intencional. → FF-35
- R47 verde e vermelho no editor: a view do Theia só recebe o conteúdo no último commit (`git show HEAD:`) de arquivo que está na última lista "Modificados" mandada para a própria aba (aba pelo remetente, nunca pelo payload); nada mais é lido. → testes de `ChangedFileBaseIpcController`, `ChangedFilesFeed` e `GitHeadContentAdapter`
- R48 espelho de comandos: o hook do Bash (Pre, Post e PostFailure) só manda o evento ao Bento por `curl` com o token num arquivo 0600; nunca reescreve o comando, nunca responde decisão (rota devolve 204 vazio) e sai sempre com 0, sem saída. A saída vem do arquivo que o próprio Claude grava em `<tmp>/claude-<uid>/.../tasks` (só leitura) e vai para um arquivo 0600 ao lado do socket do tmux, apagado quando o comando acaba ou o terminal fecha. Cada comando vira a sessão `<aba>_cmd<n>`, na pasta do comando, que sai junto com a aba. → FF-36 + matriz de `CommandMirror` e testes de `CommandMirrorHooks`
- R49 ferramentas compostas do MCP do IDE: uma chamada por intenção. `open_local_app` só abre `localhost` (confere a porta no main antes de navegar o navegador da aba); `apply_edit` aprovado já devolve os erros e avisos do arquivo; `get_workspace_context` traz cursor e seleção. O uso fica em `tool-usage.json` (0600) só com nomes de ferramenta e pares em sequência, nunca argumentos (R18). → testes de `CompositeTools`, `LocalAppProbe` e `ToolUsageLog`
- R50 a tela Ferramentas lista cada ferramenta do bento-ide, por grupo, com o que ela faz; o catálogo da tela é igual ao que o MCP serve. Na Central de Agentes, o nome do workspace e o do projeto entram nele mesmo sem aba ativa. → FF-37 e `AgentFlowLane.spec`
- R51 fluxos do navegador repetidos sem IA: um hook PostToolUse só nas ferramentas do bento-browser (204 vazio, nunca decide) mede o tamanho de cada resposta em `browser-usage.json` (0600, só nomes e tamanhos) e guarda em memória o código Playwright de cada passo. `save_flow` grava em `<aba>/.bento/fluxos` (0600; `.bento` ignorado pelo git) e `run_saved_flow` repete num processo Node à parte (nunca no main), conectado ao navegador da aba, e devolve só ok ou o passo que falhou, com print. O console do navegador só manda erros; o modo econômico (snapshot e imagem fora das respostas) é opcional em Ferramentas. → `BrowserFlows.spec`, `FlowRun.integration.spec`, `CompositeTools.spec`
- R52 terminal de projeto Python já nasce com o virtualenv, como no PyCharm, venha de onde vier (aba, Claude CLI e os comandos dele, espelho de comandos, terminal do Code): toda sessão tmux passa pelo `TmuxCliSessionAdapter`, e o shell do Theia sem sessão tmux pelo `PythonShellEnv`. Ativar é só variável (venv/bin na frente do PATH, `VIRTUAL_ENV`, sem `PYTHONHOME`), nunca `source activate` (fish). Venv = `.venv`/`venv`/`env` com `pyvenv.cfg` e `bin/python`, symlink seguido (o `.venv` da raiz nas pastas compartilhadas vale; quebrado é ignorado); worktree sem venv usa o da raiz; layout `src/` põe a `src` da própria pasta na frente do PYTHONPATH (senão o `pip install -e .` da raiz venceria). A detecção só faz stat e lê o `.git` da worktree, nunca executa nada do projeto; o ambiente da chamada vence. → FF-38, `pythonTerminalEnv.spec`, `PythonShellEnv.spec`
- R53 o bento-browser sobe com `--caps devtools,testing,storage` e nunca com `network`: asserções e sessões sim, resposta de API simulada não (testes usam o backend real e local). Fluxo salvo pode ter asserções finais (`checks`), gravadas como código com os textos em literal JSON; o replay recebe `expect` e, sem nenhuma asserção, o ok volta com aviso. → `IdeMcp.spec`, `BrowserFlows.spec`, `FlowRun.integration.spec`
- R54 fluxos e perfis de login sem segredo exposto: `save_flow` troca o valor digitado por `params.<nome>` e qualquer valor de `<aba>/.bento/segredos.env` (0600) por `secrets.<CHAVE>`, e recusa salvar se um segredo ainda aparecer no arquivo; `run_saved_flow` passa params e segredos ao processo à parte só pela entrada padrão (nunca argv, env, log ou IPC) e todo erro devolvido troca o valor por `<segredo:CHAVE>`. `save_session`/`use_session` guardam a sessão em `<aba>/.bento/sessoes/<perfil>.json` (0600, pasta 0700), lida e escrita só no processo à parte, e devolvem só nome, contagens e ok; sessão vencida com `login_flow` é renovada pelo fluxo salvo, sem IA. → `FlowParams.spec`, `SessionRun.integration.spec`, `CompositeTools.spec`
- R56 clique e gravação com rede de segurança: `click_smart` roda num processo Node à parte, conectado ao navegador da aba; tenta o clique normal curto e, se falhar, devolve o motivo (o que está no ponto, animação, fora da tela, desabilitado) e o contorno usado (rolar, esperar a animação, clique forçado em animação sem fim ou, por último, clique por DOM avisando que um usuário real talvez não conseguisse); nunca devolve a página inteira, e `mode: real` nunca usa DOM. `prepare_recording` lê o tamanho real da janela antes de gravar; `finish_recording` e `check_video` conferem o vídeo com o ffmpeg do Playwright e vídeo vazio volta como erro, nunca vira GIF. → `PageProbe.integration.spec`, `FfmpegVideoProbeAdapter.spec`, `PageTools.spec`
- R20 worktree sujo nunca é destruído sem `force` (fechar aba e tela Recursos). A checagem roda antes de a aba sair; tmux e `git worktree remove` rodam depois, em segundo plano, e falha só vai para o log (a worktree sem aba sai pela tela Recursos). Aba aberta numa worktree que já existia (botão "Entrar" de Recursos, conferida no `git worktree list` do projeto) nunca apaga a worktree nem a branch ao fechar. → FF-06; pool de views quentes limitado. → FF-05

## Interface
- R21 visual segue `docs/system-design.md`: estilo tmux, fonte do app em cabeçalhos e títulos, mono só para código. → FF-15 (cabeçalhos e modais) + revisão
- R44 código em JetBrains Mono embutida no app (OFL), no editor e nos terminais; ligaduras desligadas; só o padrão muda, a fonte salva nas configurações vence. → FF-34 + teste de `preferences/preferenceDefaults`
- R22 textos em português, primeira letra maiúscula nos rótulos. → revisão
- R38 hover instantâneo no renderer: sem `transition-colors`/`-opacity`/`-all`. → FF-27

## Forma de trabalhar
- R23 nunca abrir janela (Electron, e2e, Playwright com tela) sem o ok da Heloysa.
- R24 toda entrega termina em commit, sem esperar pedido, depois do R25 verde: Conventional Commits em inglês (`feat:`, `fix:`, `docs:`...), um commit por entrega, seguido de push e release (nova tag `v*`, `docs/distribuicao.md`); a validação é no app instalado já atualizado; nunca colocar atribuição ao Claude em commit/MR.
- R25 feature ou correção segue o fluxo `/dev-workflow`; antes de dizer pronto (e de commitar, R24): `yarn check:all`, `yarn build` (e `yarn build:ide` se tocar no Theia) e nenhum Chromium de teste órfão.
- R26 outra sessão mexendo nos mesmos arquivos: parar e perguntar; nunca desfazer mudança alheia.
- R55 o Bento está em construção e toda ideia é bem-vinda, mas nada externo é confiável por padrão: Claude Code, Playwright MCP, flags, hooks e versões novas podem falhar, mudar ou ser bloqueados (ex.: organização com `disableSideloadFlags` recusa `--mcp-config` e `--plugin-dir`, e a aba perderia os dois MCP sem aviso; o PostToolUse do Bash às vezes chega sem saída). Antes de adotar um recurso externo, validar no ambiente real e ter teste do caso de falha; quando ele falhar, o Bento percebe, avisa a pessoa e segue funcionando com o que é dele (script local), nunca quebra calado. → `CommandMirror.matrix.spec` (fim vazio com comando rodando)
