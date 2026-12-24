# O que depende do tmux: MCPs, abas e workspaces

Complemento do `PLANO-terminal-proprio.md`. Lido do código em 23/12/2026. Regra da troca: nada abaixo pode mudar de comportamento.

## 1. Armadilhas que quebram sem aviso

- **Árvore de processos do Claude.** `claudeRunning` é verdadeiro quando o processo do painel tem um filho chamado `claude` (há um `sh -c` no meio). Se o serviço abrir o Claude direto, o launcher acha que ele saiu e **encerra e reabre o Claude vivo** ao entrar na aba. A hibernação e a Central de Agentes também erram. Manter o `sh -c`, ou mudar a regra junto, com teste.
- **Encerrar leva os MCPs.** `killSession` segue a árvore a partir do PID do painel. Sem PID exato, `bento-browser` e os outros MCPs ficam órfãos.
- **Lista de sessões.** Vários módulos tratam `listSessions` como a verdade, inclusive para os `_cmd<n>`. Comandos sem PTY continuam tendo de aparecer nela. Senão: arquivos de espelho vivos são apagados (`pruneMirrorFiles`), a numeração se repete, o limite de 10, o fechamento da aba e a hibernação deixam de alcançá-los.
- **Falha não é lista vazia.** `listSessions` devolve `[]` em qualquer erro. Com serviço, isso dispara a restauração pós-reinício por engano.
- **Painéis do usuário.** O Bento cria um painel por sessão, mas o terminal comum é um tmux completo: o `~/.tmux.conf` da pessoa permite dividir a tela, abrir janelas, modo de cópia, mouse e barra de status. O serviço simples **perde isso**. Precisa de decisão antes da fase 3.

## 2. MCPs

- **`bento-ide`**: HTTP com porta lembrada e token por aba. Não usa tmux. Claude que sobrevive ao fechar o app volta a alcançá-lo. Manter.
- **`bento-browser`**: filho do Claude. A porta é religada na abertura só para abas com sessão `_claude` viva (`restoreBrowserPorts`, via `hasSession`). Se responder errado, o navegador da aba se perde.
- **Navegador de versão antiga**: detectado por `/proc` (`liveMcpPorts`). Vale igual depois de atualizar.
- **`list_environment_resources`** e tela Recursos: a memória por aba sai dos PIDs dos painéis (`ProcTabMemoryAdapter`).
- **MCPs do usuário e do projeto**: nascem com o ambiente da sessão. O serviço precisa entregar o mesmo ambiente (PATH, venv, `CLAUDE_CONFIG_DIR`, sem `ANTHROPIC_API_KEY` em conta de login, `CLAUDE_CODE_DISABLE_AGENT_VIEW`).
- **Hooks** (comandos, conversa, navegador, Revisão): vão por HTTP ou arquivo. Não usam tmux, mas o espelho usa `/proc`.

## 3. Abas e workspaces

- **Abrir e trocar de aba**: `ensureSession`, idempotente pelo nome.
- **Fechar aba e remover projeto**: encerram `<aba>`, `_claude` e `_cmd<n>`; só depois saem worktree e branch. Worktree suja continua bloqueando (R20).
- **Limpeza na abertura**: encerra `bento_*` sem aba em `tabs.json`. Um serviço compartilhado entre o Bento instalado e o de desenvolvimento mataria as sessões um do outro. Um serviço por pasta de configuração.
- **Barra de abas e painel do Claude**: usam `tmuxSessionName`. Manter o campo e o formato do nome.
- **Central de Agentes**: título do painel (nome da conversa e spinner) e última atividade. O serviço precisa do título por OSC e de "atividade" com o mesmo sentido.
- **Hibernação**: mesmos dois dados. Atividade zerada depois de reiniciar o serviço não pode encerrar Claude em uso.
- **Terminais do Theia**: o backend troca o shell por `attach` quando a pasta é de uma aba (`bento-backend-module`, `TmuxSessionResolver`). Os `attach` do Claude e dos comandos não podem ter o ambiente reescrito. Vários terminais na mesma aba mostram a mesma sessão.
- **Aviso de ferramenta ausente e log de memória**: citam tmux (`ExternalToolsCheckAdapter`, `memorySnapshots`).

## 4. Problemas que já existem hoje

- **`BENTO_TAB_INDEX` e `BENTO_PORT_OFFSET` iguais em todas as abas (confirmado).** Os 11 Claudes abertos, de abas diferentes, têm 18 e 340. O adaptador passa essas variáveis no ambiente do comando `tmux`, mas a sessão herda o do servidor. Reproduzido num socket temporário. Correção: passar por `-e`, com teste de duas sessões. Sessões já abertas só mudam ao serem recriadas. Nas 44 sessões vivas (terminal, Claude e comandos), todas tinham valor errado.
- **Portas repetidas entre projetos (confirmado).** `portOffset` é `(índice da aba no projeto - 1) * 20`: em 22 abas há só 10 valores, e 10 abas têm 0. Só corrigir o `-e` não evita a colisão. O navegador da aba já procura a porta livre; as variáveis não.
- **Caminhos do AppImage dentro dos terminais (confirmado).** Os 42 painéis com processo têm `LD_LIBRARY_PATH`, `PATH`, `APPDIR`, `XDG_DATA_DIRS` e `GSETTINGS_SCHEMA_DIR` apontando para `/tmp/.mount_*`, herdados do servidor tmux. Programas do sistema podem carregar bibliotecas do Bento, e a pasta some quando o app atualiza.
- **Duas abas na mesma pasta (pelo código, não testado na tela):** o resolvedor pega a primeira do `tabs.json`, então o terminal comum da segunda abriria a sessão da primeira.

## 5. Como garantir que não regride

- Os mesmos testes de contrato rodam contra o adaptador tmux e o novo: `TmuxCliSessionAdapter.spec`, `TmuxAgentProbe.integration.spec`, `ProcTabMemoryAdapter.spec`, `SessionSnapshots.spec`.
- Continuam verdes: `TaskTabUseCases`, `ReapOrphanSessions`, `RestoreAfterReboot`, `EnvironmentTabs`, `ClaudeTerminalLauncher`, `ClaudeHibernation`, `CommandMirror.matrix`, `ListAgentsOverview`, FF-41.
- Testes que faltam antes de trocar: resolvedor e backend do Theia (não há spec), árvore `sh` → `claude` → MCP encerrada por inteiro, variáveis por aba, e espelho sem PTY contra limite, limpeza e numeração.
- Escolha por configuração, tmux como padrão até tudo passar; aba antiga continua no tmux.
