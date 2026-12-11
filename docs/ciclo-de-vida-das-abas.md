# Ciclo de vida das abas (processos e memória)

Cada aba tem um worktree, duas sessões tmux e um navegador headless. Esta página diz o que nasce e morre com ela.

## O que é de cada aba
- Sessão `<aba>`: o terminal comum.
- Sessão `<aba>_claude`: o Claude Code e os MCPs que ele sobe (`bento-ide` por HTTP, `bento-browser`, os do usuário e os do projeto).
- Navegador: proxy na porta `39300 + portOffset` e, só quando usado, um Chromium headless (ver `navegador-integrado.md`).
- Regras no `core-domain/features/task-tabs/domain/TabSessions.ts`; a decisão de hibernar no `core-domain/features/agents/domain/IdleClaudePolicy.ts`.

## Fechar a aba
1. `CloseTaskTabUseCase` encerra as duas sessões (`sessionsOfTab`). Vale também para remover projeto do workspace (`ReleaseProjectTabsUseCase`).
2. `TmuxCliSessionAdapter.killSession` lê a árvore de processos dos panes antes do `kill-session`, e depois manda `SIGTERM`, espera 1,5 s e `SIGKILL` no que sobrou. Processo que ignora `SIGHUP` (MCP, `nohup`) não fica para trás.
3. O navegador da aba para, o perfil é apagado e o proxy fecha a porta.

Fechar o **app** não fecha as sessões tmux, de propósito: as conversas continuam quando o Bento abre de novo. Só os navegadores morrem com o app.

## Abrir o Bento
- `ReapOrphanSessionsUseCase`: encerra as sessões `bento_*` e `bento_*_claude` sem aba salva em `tabs.json` (aba fechada à força, versões antigas que não encerravam a `_claude`). No log fica só a contagem, sem nomes.
- `OrphanBrowserReaper`: encerra Chromium com perfil na pasta `browser` do Bento e apaga os perfis.

## Claude parado em aba hibernada
- A cada 10 min, `ClaudeHibernation` olha as abas hibernadas (fora das 3 views quentes). Claude rodando, sem spinner de trabalho no título do pane e sem atividade na sessão há 2 h ou mais: a sessão `<aba>_claude` é encerrada (com a árvore de processos) e a aba é marcada em `<config do Bento>/claude-resume.json` (0600, pasta 0700; `BENTO_CLAUDE_RESUME_PATH` sobrescreve).
- Ao reabrir a aba, o Claude volta com `--continue` (flag oficial: retoma a conversa mais recente da pasta). Sem conversa para continuar (pasta ou conta trocada), abre uma nova. A marca vale uma vez.
- Reinício do PC (o tmux some): toda aba cujo Claude foi aberto pelo Bento fica marcada em `claude-resume.json` (`linked`) e, ao abrir de novo, volta com `--continue`. ↺ e `/exit` continuam abrindo um Claude novo. A marca sai quando a aba é fechada (na passada de 10 min). Na aba raiz (pasta do projeto), o `--continue` pega a conversa mais recente da pasta, mesmo uma feita fora do Bento.
- Só metadados do tmux e a árvore de processos são lidos; nunca a saída do terminal.

## MCPs compartilhados entre abas (avaliado, não feito)
Cada Claude sobe os próprios MCPs: os globais do usuário (`gitlab-*`, `aikido`), os do projeto (`playwright`, `serena`) e o `bento-browser`. O `playwright` do projeto sobe mesmo bloqueado por `--disallowedTools`, que nega as ferramentas mas não impede o processo.

Compartilhar exigiria duas coisas que esbarram nas regras:
- `--strict-mcp-config` com uma cópia das configs do usuário para arquivos do Bento. Essas configs trazem tokens (`~/.claude.json`), e copiar credencial viola R18 (credencial não trafega nem vai para outro arquivo) e o espírito de R19 (nada fora do Bento muda, `~/.claude*` intocado).
- Um multiplexador de MCP stdio (um processo atendendo vários Claudes), que nem todo servidor aguenta (estado por sessão).

O que já reduz sem mexer em credenciais: o `bento-browser` virou um processo por aba (sem npx), Claude parado de aba hibernada é encerrado, e fechar a aba mata a árvore inteira. Se quiser ir além, a decisão é sua: por exemplo, desligar MCPs pesados no `.mcp.json` do projeto, ou aceitar um `--strict-mcp-config` que só leve os MCPs sem token.

## Testes (sem janela)
- `TaskTabUseCases.spec.ts`: fechar a aba encerra `<aba>` e `<aba>_claude`; limpeza de órfãs na abertura.
- `TmuxCliSessionAdapter.spec.ts`: tmux real em socket temporário; processo com `nohup` morre junto com a sessão.
- `processTree.spec.ts`, `IdleClaudePolicy.spec.ts`, `ClaudeHibernation.spec.ts` (inclui a retomada com `--continue`).
- Navegador: ver `navegador-integrado.md`.
