# Claude Code no terminal do Theia + MCP do IDE

## Como usar
1. Abra uma aba do projeto e clique em **Claude CLI** (ao lado de Terminal e Chat).
2. O painel da direita passa a mostrar o `claude` original num terminal nativo do Theia. O chat continua montado e volta ao clicar em **Chat** (ou **Claude CLI** de novo).
3. A conta mostrada no topo é a conta ativa global. O terminal usa a conta com que a sessão nasceu; se a ativa mudar, aparece o aviso **Terminal usa "X" · reiniciar**. Reiniciar só acontece se você clicar.

## O que roda
- Cada aba tem uma sessão tmux própria do Claude: `<sessão da aba>_claude`. O processo sobrevive a esconder o painel e a recarregar o Theia.
- Login: o do próprio Claude Code (OAuth). O app só aponta `CLAUDE_CONFIG_DIR` para a pasta da conta ativa e remove `ANTHROPIC_API_KEY`; não lê nem repassa credenciais.
- O terminal não é interceptado: nada do que se digita ou imprime é lido.
- Voltar para a primeira página e entrar de novo não fecha o CLI: a view do Theia só é escondida, e o modo (CLI ou chat) fica guardado por workspace + projeto (`model/claudePanelMemory.ts`). Largura do painel do CLI: fonte única no Bento, a última largura real por workspace + projeto (vale para todas as abas do projeto). O Theia de cada aba mede em todo resize e avisa (`window.bentoClaudePanel`, canal `claude-panel-ipc`, aba vinda do remetente); ao mostrar ou trocar de aba só aplica se a real for diferente, e foco nunca redimensiona. Primeiro uso: largura do chat. O tmux é reanexado (`has-session` antes de criar), nunca duplicado.

## Colar print no Claude
- Ctrl+V (ou Ctrl+Shift+V) com imagem e sem texto na área de transferência vira ^V para o Claude Code, que lê a imagem sozinho (`wl-paste`/`xclip`). Com texto, a colagem é a normal do terminal. Sem isso o Theia entregava o Ctrl+V à colagem do navegador, que só cola texto (`claudeImagePaste.ts`, ligado em `BentoClaudeTerminalContribution`).

## Ordem dos arquivos na Revisão (hook)
- No mesmo `--settings` vai um hook oficial `PostToolUse` (Write|Edit|MultiEdit|NotebookEdit) que grava só "<ms>\t<caminho>" em `<config do Bento>/review-touches/<hash da pasta da aba>.log` (0600, ou `BENTO_REVIEW_TOUCH_DIR`). Conteúdo do arquivo e da conversa nunca é gravado; o hook sai sempre com 0.
- A Revisão numera os arquivos pela primeira vez que o Claude os tocou (×N quando mais de uma); sem registro, vão para o fim sem número. O registro é zerado quando a aba fica sem mudanças.
- Lista e diff: `git status -z` (caminhos com acento), base no índice (o que foi aceito não volta), binário e >512 KB aparecem sem diff de texto, CRLF/LF não conta como mudança, e o diff mostra todo trecho alterado com o contexto igual recolhido. Detalhes em `planos/PLANO-revisao.md`.

## Memória compartilhada por projeto
- Toda aba, worktree e conta do mesmo repositório usa a mesma memória automática do Claude: o Bento passa `--settings '{"autoMemoryDirectory":"<pasta>"}'` (setting oficial) com a pasta `<config do Bento>/claude-memory/<raiz do repo codificada>` (ou `BENTO_CLAUDE_MEMORY_DIR`). Worktree resolve para a raiz pelo `.git` (`gitdir: <repo>/.git/worktrees/<n>`). Projetos diferentes nunca se misturam.
- Na primeira abertura de cada projeto, a memória que já existia em cada conta do Bento e no `~/.claude` (ou `$CLAUDE_CONFIG_DIR`) é copiada (as origens só são lidas, nunca apagadas): arquivo igual é pulado, diferente vira `nome.<conta>.md` com linha no `MEMORY.md`, e o `MEMORY.md` é unido sem duplicar linhas. Cada origem é migrada uma vez (registro em `.bento-memory-migrations.json`); chamadas simultâneas são enfileiradas. Pastas 0700, arquivos 0600.
- Não vale para o chat do Bento (`claude -p`) nem para o `claude` rodado fora do Bento: lá a memória continua a de cada conta.

## MCP `bento-ide`
Servidor HTTP em `127.0.0.1` dentro do app, ligado ao `claude` pela flag oficial `--mcp-config` (arquivo 0600 por aba em `<config do Bento>/mcp/`, ou `BENTO_MCP_DIR`).

Ferramentas: `open_file`, `open_file_at_line`, `reveal_file`, `get_active_editor`, `get_open_files`, `get_editor_selection`, `get_cursor_position`, `get_active_file_content`, `get_workspace_context`, `get_diagnostics`, `show_diff`, `apply_edit`, `check_edit`, `execute_ide_command`.

## Orientação e ferramentas (Configurações > Ferramentas)
- O `--append-system-prompt` vem de `buildIdeGuidance` (core-domain `tools-settings`): usar o `bento-ide` em vez de adivinhar; no primeiro uso de um servidor do Bento, carregar todas as ferramentas dele de uma vez; juntar ações numa chamada e paralelizar o que é independente; com o navegador ligado, usar só o `bento-browser` e abrir o app local com `open_local_app`, que confere se o servidor está de pé.
- Com o navegador ligado, a orientação traz o planejamento de testes como passo inicial: ler o código, repetir fluxos salvos com `run_saved_flow`, verificar por script Playwright headless no terminal, explorar pelo `bento-browser` (com `browser_find`), juntar passos, print só como prova e teto de ações; fluxo explorado que vai ser verificado de novo vira `save_flow`.
- A tela **Ferramentas** (menu de Configurações) explica o `bento-ide` (sempre ligado) e o `bento-browser`, e tem os toggles do navegador e do bloqueio de navegadores concorrentes. Detalhes em `navegador-integrado.md`.

## Segurança
- Token por aba (HMAC com segredo local 0600); sem token válido: 401. Requisições com `Origin` ou `Host` não local: 403.
- Todo caminho é resolvido (seguindo links simbólicos) e precisa ficar dentro da pasta da aba; respostas nunca trazem arquivos de fora.
- `apply_edit` nunca grava sozinho: mostra a mudança no próprio editor (vermelho/verde) com ✓/✕ (Ctrl+Enter aplica, Esc rejeita). Responde em até 25 s; se a pessoa ainda não decidiu, devolve `pending` com um `edit_id` e o Claude continua com `check_edit` (sem repetir a edição), para a chamada não estourar o limite de tempo do cliente MCP. Recusar, não responder em 3 min, arquivo com alterações não salvas ou arquivo que mudou no disco: nada é gravado. A aba precisa estar ativa.
- `execute_ide_command` aceita só: `core.save`, `core.saveAll`, `core.undo`, `core.redo`.
- Nada é registrado em log (nem conteúdo, nem caminhos).

## Limites conhecidos
- Se o app reinicia, a sessão do Claude que já estava aberta continua usando a configuração MCP antiga; a porta é lembrada, então normalmente segue funcionando. Se não, use **reiniciar**.
- Sessão que já existia quando o app abriu tem conta "desconhecida": o aviso de troca de conta não aparece para ela.
- Integração nativa com IDE (diff com aprovação dentro do próprio Claude Code, seleção automática) não foi feita.
- Termos de uso: o modo terminal roda o binário não modificado com o login da própria pessoa. Confirmar com a Anthropic por escrito antes de distribuir.

## Arquivos que o Claude altera

- **Link no terminal:** Ctrl+clique abre caminho com pasta (`src/a.ts:40:3`) e também nome sem pasta (`Write(Modal.spec.ts)`, `README.md`). O nome sem pasta só vira link se o arquivo existir na pasta da aba, no workspace ou numa worktree git do repositório (a resposta fica guardada 30 s).
- **Modificados:** parte do explorador do Code com o diff da sessão:
  - a pasta da aba (cada repositório, num ambiente com vários);
  - as worktrees dos mesmos repositórios fora da aba (ex.: `boss2.0-wt/<tarefa>`, que o Claude cria), só com arquivos alterados depois que o Claude da aba começou (`session_created` da sessão tmux `*_claude`).
  - Mais recente primeiro; até 200 da aba e 100 de fora.
- **Abrir sozinho:** cada arquivo que entra na lista abre no editor em segundo plano, sem tirar o foco do terminal. A primeira lista ao abrir a aba não abre nada. Apagados e binários não abrem; no máximo 5 de uma vez.
- **Como chega:** o main lê a aba à vista a cada 2 s (`ChangedFilesFeed` + `SessionChangedFilesScanner`, só leitura: `git status`, `git worktree list`, `stat`) e manda pelo preload da view (`window.bentoChangedFiles`). Worktrees de fora são relidas a cada 10 s. Só caminhos; nada de conteúdo.
