# Ciclo de vida das abas (processos e memória)

Cada aba tem uma pasta (a do projeto ou uma worktree), duas sessões tmux fixas, os terminais de comando e um navegador headless. Esta página diz o que nasce e morre com ela.

## O que é de cada aba
- Sessão `<aba>`: o terminal comum.
- Sessão `<aba>_claude`: o Claude Code e os MCPs que ele sobe (`bento-ide` por HTTP, `bento-browser`, os do usuário e os do projeto).
- Sessões `<aba>_cmd<n>`: um terminal por comando do Claude (espelho de comandos). Ao terminar o comando, a sessão fica só com a saída na tela (`remain-on-exit` do tmux), sem processo nenhum. No máximo 10 por aba (`COMMAND_SESSION_LIMIT`): passou disso, fecha o mais antigo já terminado e a aba dele some do Theia.
- Histórico de comandos (painel "Comandos" no Theia): cada comando espelhado que terminou, com a saída (o fim, até 200 KB; 20 MB por aba), em `<config do Bento>/command-history/<aba>/` (0600, pasta 0700; `BENTO_COMMAND_HISTORY_DIR` sobrescreve), com os valores de `<aba>/.bento/segredos.env` trocados por `<segredo:CHAVE>`. Nunca vai para o log nem sai da máquina.
- Navegador: proxy na porta `39300 + portOffset` e, só quando usado, um Chromium headless (ver `navegador-integrado.md`).
- Regras no `core-domain/features/task-tabs/domain/TabSessions.ts`; a decisão de hibernar no `core-domain/features/agents/domain/IdleClaudePolicy.ts`.

## Fechar a aba
1. `CloseTaskTabUseCase` encerra as duas sessões (`sessionsOfTab`). Vale também para remover projeto do workspace (`ReleaseProjectTabsUseCase`).
2. `TmuxCliSessionAdapter.killSession` lê a árvore de processos dos panes antes do `kill-session`, e depois manda `SIGTERM`, espera 1,5 s e `SIGKILL` no que sobrou. Processo que ignora `SIGHUP` (MCP, `nohup`) não fica para trás.
3. O navegador da aba para, o perfil é apagado e o proxy fecha a porta.
4. O histórico de comandos da aba é apagado.

Fechar o **app** não fecha as sessões tmux, de propósito: as conversas continuam quando o Bento abre de novo. Só os navegadores morrem com o app.

## Abrir o Bento
- `ReapOrphanSessionsUseCase`: encerra as sessões `bento_*` e `bento_*_claude` sem aba salva em `tabs.json` (aba fechada à força, versões antigas que não encerravam a `_claude`) e os terminais de comando além dos 10 mais novos de cada aba. No log fica só a contagem, sem nomes.
- O histórico de comandos e a conversa guardada de abas que não existem mais são apagados.
- `OrphanBrowserReaper`: encerra Chromium com perfil na pasta `browser` do Bento e apaga os perfis.

## Claude parado em aba hibernada
- A cada 5 min, `ClaudeHibernation` olha as abas hibernadas (fora das views quentes: 6, ou 4 com menos de 3 GB disponíveis, ou 2 com menos de 1,5 GB). Claude rodando, sem spinner de trabalho no título do pane e sem atividade na sessão há 30 min ou mais: a sessão `<aba>_claude` é encerrada (com a árvore de processos, MCPs e navegador headless inclusos), os terminais de comando da aba fecham (a saída fica no histórico) e a aba é marcada em `<config do Bento>/claude-resume.json` (0600, pasta 0700; `BENTO_CLAUDE_RESUME_PATH` sobrescreve).
- Conversa de cada aba: o Bento abre o Claude com `--session-id <uuid>` e guarda o id em `<config do Bento>/claude-conversations.json` (0600; só o id, `BENTO_CLAUDE_CONVERSATIONS_PATH` sobrescreve). O hook `SessionStart` (e os do Bash) manda o `session_id` atual, então `/clear` troca o id guardado. Várias abas podem estar na mesma pasta, e o `--continue` pegaria a conversa mais recente da pasta, talvez de outra aba.
- Ao reabrir a aba, o Claude volta com `--resume <id da aba>`. Se a conversa não existir mais (conta trocada, conversa apagada), o terminal avisa e abre uma nova. Aba antiga sem id guardado ainda volta com `--continue`. A marca vale uma vez.
- Reinício do PC (o tmux some): toda aba cujo Claude foi aberto pelo Bento fica marcada em `claude-resume.json` (`linked`) e, ao abrir de novo, volta à conversa dela do mesmo jeito. ↺ e `/exit` continuam abrindo um Claude novo. A marca sai quando a aba é fechada (na passada de 5 min).
- Só metadados do tmux e a árvore de processos são lidos; nunca a saída do terminal.

## Memória e tempos no log
- Tela Recursos: a RAM de cada pasta tem a dica por parte (Claude e MCPs, navegador, terminais de comando e quantos são, terminal).
- Log de diagnóstico: marcas de tempo (`scope: timing`: app pronto, janela pronta, backend do Theia, view carregada, troca e criação de aba; só passo e ms) e, ao abrir e a cada 15 min, a memória disponível e quantas sessões tmux e terminais de comando existem. A tela de logs resume as marcas em "Tempos da sessão".

## MCPs compartilhados entre abas (avaliado, não feito)
Cada Claude sobe os próprios MCPs: os globais do usuário (`gitlab-*`, `aikido`), os do projeto (`playwright`, `serena`) e o `bento-browser`. O `playwright` do projeto sobe mesmo bloqueado por `--disallowedTools`, que nega as ferramentas mas não impede o processo.

Compartilhar exigiria duas coisas que esbarram nas regras:
- `--strict-mcp-config` com uma cópia das configs do usuário para arquivos do Bento. Essas configs trazem tokens (`~/.claude.json`), e copiar credencial viola R18 (credencial não trafega nem vai para outro arquivo) e o espírito de R19 (nada fora do Bento muda, `~/.claude*` intocado).
- Um multiplexador de MCP stdio (um processo atendendo vários Claudes), que nem todo servidor aguenta (estado por sessão).

O que já reduz sem mexer em credenciais: o `bento-browser` virou um processo por aba (sem npx), Claude parado de aba hibernada é encerrado, e fechar a aba mata a árvore inteira. Se quiser ir além, a decisão é sua: por exemplo, desligar MCPs pesados no `.mcp.json` do projeto, ou aceitar um `--strict-mcp-config` que só leve os MCPs sem token.

## Testes (sem janela)
- `TaskTabUseCases.spec.ts`: fechar a aba encerra `<aba>` e `<aba>_claude`; limpeza de órfãs na abertura.
- `TmuxCliSessionAdapter.spec.ts`: tmux real em socket temporário; processo com `nohup` morre junto com a sessão.
- `processTree.spec.ts`, `IdleClaudePolicy.spec.ts`, `ClaudeHibernation.spec.ts` (retomada com `--resume` da aba e o `--continue` de aba antiga), `ClaudeConversations.spec.ts`.
- `TabSessions.spec.ts`, `ReapOrphanSessionsUseCase.spec.ts` e `CommandMirror.matrix.spec.ts` (limite de 10 terminais), `CommandHistory.spec.ts` (limites, segredos, apagar ao fechar e na abertura).
- Navegador: ver `navegador-integrado.md`.
