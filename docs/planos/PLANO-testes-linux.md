# Fases 2 e 3 no Linux: etapas e testes

Complemento do `PLANO-terminal-proprio.md`. Substitui o critério antigo ("passa a matriz" e "passam os testes do adaptador"), que é fraco.

## 1. Por que o critério antigo não basta

- A matriz do `CommandMirror` usa terminais de mentira. Ela confere o arquivo copiado, nunca o que aparece na tela. Tirar o tmux poderia quebrar a tela com a matriz verde.
- O Claude dos testes é simulado (`bash -c 'sleep; eval'`).
- O `TmuxCliSessionAdapter.spec` tem 4 testes.

Observado no Claude Code 2.1.357: o comando roda em `bash -c "source <snapshot> && ..."`, sem TTY, com stdout e stderr no mesmo arquivo `tasks/<id>.output`, e herda `TERM=tmux-256color`.

Sondas rodadas em 23/12/2026 no espelho atual, todas corretas: mesmo comando em duas pastas (5 rodadas), comando contido em outro, `&`, saída binária sem quebra no fim, leitura da entrada. Pelo código, o pareamento é só pela linha do comando; comandos iguais fora de ordem continuam um risco não reproduzido.

## 2. Etapas

### 2A. Congelar o comportamento atual (antes de mudar código)
- Teste com tmux real em socket temporário: roda o caso e guarda o texto da tela (`capture-pane`). É o gabarito.
- Passa quando todos os casos da seção 3 têm gabarito. Os bugs de variáveis (seção 5) são corrigidos antes, para não virarem gabarito.

### 2B. Espelho sem tmux, atrás de uma chave
- Terminal virtual no Theia. As sessões `_cmd<n>` continuam na lista de sessões.
- Passa quando a tela nova é igual ao gabarito, comparada num xterm headless.

### 2C. Convivência e troca
- Chave desligada por padrão; terminais antigos continuam no tmux; ligar e desligar não perde nada.
- Passa com uma semana de uso real sem diferença.

### 3A. Contrato
- Uma suíte única do `TerminalSessionGateway` e da sondagem, que hoje roda contra o tmux e fica verde.

### 3B. Serviço
- A mesma suíte roda contra o serviço, sem exceções por implementação.

### 3C. Persistência e falhas
- Critérios do `PLANO-persistencia-sessoes.md` e armadilhas do `PLANO-dependencias-sem-regressao.md`.

### 3D. Reserva e troca
- tmux é o padrão. Sessão que existe no tmux fica nele; só sessão nova nasce no serviço.
- Se o serviço não responder, a sessão nova vai para o tmux, com aviso. Nada é restaurado.
- Passa quando voltar ao tmux não exige apagar nada.

## 3. Casos dos comandos (etapas 2A e 2B)

Cada caso confere: tela, pasta, status, código de saída e histórico.

- **Forma:** aspas, `$()`, heredoc, várias linhas, pipes, `&&`, `;`, `cd`, `exit`, comando de 10 mil caracteres.
- **Texto:** acentos, emoji, caracteres largos, UTF-8 cortado no limite de 256 KB, binário, byte nulo.
- **Tela:** quebra `\n` sem `\r` (hoje o tmux converte; sem ele o texto sai em escada), `\r` de progresso, cores, limpar tela, mover cursor, tela alternativa, linha de 100 mil caracteres, sequência que muda título ou área de transferência.
- **Volume:** vazio, sem quebra no fim, 20 mil linhas, acima de 200 KB, saída infinita interrompida.
- **Tempo:** menos de 10 ms, longo e silencioso, fim antes do começo no hook, PostToolUse vazio, segundo plano, interrompido, tempo esgotado.
- **Concorrência:** comandos iguais em pastas e abas diferentes, ordem de início invertida, 100 ao mesmo tempo, mais de 10 por aba.
- **Ambiente:** bash, zsh e fish como shell da pessoa; venv; caminho com espaço e acento; pasta apagada; worktree.
- **Segurança:** segredo do `segredos.env` partido em dois pedaços da saída. Conferir a tela e o histórico.
- **Ciclo:** fechar o terminal com o comando rodando, fechar e abrir o app, fechar a aba, hibernar, reiniciar.

## 4. Casos do serviço (etapas 3A a 3D)

- Criar duas vezes o mesmo nome; criar em paralelo.
- Ambiente por sessão: duas abas com `BENTO_TAB_INDEX` diferentes (hoje falha, ver dependências), venv, conta do Claude.
- `TERM`, `COLORTERM` e `TMUX` vistos pelo comando, comparados com hoje.
- Árvore `sh` → `claude` → MCP encerrada inteira, inclusive quem ignora SIGHUP.
- Título e última atividade iguais aos do tmux para a mesma entrada.
- Redimensionar, dois clientes com tamanhos diferentes, reconectar com programa de tela cheia.
- Teclado: Ctrl+C, Ctrl+D, Ctrl+Z, setas, colar texto grande, acentos, mouse.
- Matar o serviço, o app e o Theia, um de cada vez, no meio de uma saída.

## 5. Variáveis por aba (validar ao corrigir, no tmux e no serviço)

Ler o ambiente do processo (`/proc/<pid>/environ`), não os argumentos passados. Cada teste sobe o servidor já com valores "envenenados" no ambiente.

- **Duas abas em sequência:** cada uma com o seu `BENTO_TAB_INDEX` e `BENTO_PORT_OFFSET`.
- **Todos os caminhos de criação:** abrir aba, trocar de aba, Claude, reiniciar o Claude (↺), comando espelhado, "Rodar de novo", restauração depois de reiniciar, aba adotada de worktree e ambiente com vários repositórios.
- **Terminais sem sessão tmux** (`PythonShellEnv`): não herdam os valores de outra aba.
- **Entre projetos:** duas abas de projetos diferentes não recebem o mesmo offset. Inclui fechar aba e abrir outra, e as abas já salvas em `tabs.json`.
- **Outras variáveis herdadas do servidor:** `CLAUDE_CONFIG_DIR` (aba sem conta não herda a de outra), `ANTHROPIC_API_KEY`, `VIRTUAL_ENV`, `PWD`.
- **AppImage:** nenhuma variável do terminal aponta para `/tmp/.mount_*`, inclusive depois de atualizar o app; o que a pessoa já tinha no `PATH` e no `LD_LIBRARY_PATH` continua.
- **Portas de verdade:** dois servidores de teste usando `BENTO_PORT_OFFSET` sobem ao mesmo tempo.
- **Sessões antigas:** o que muda para quem já está aberta fica escrito e testado.

## 6. Como testar

- **Unidade:** regras sem processo.
- **Integração sem janela:** bash, tmux e serviço reais em pasta temporária. É onde ficam as seções 3 e 4.
- **Claude real:** um roteiro com `claude -p` rodando comandos da seção 3, fora do CI, a cada versão nova do CLI. Gasta cota da conta.
- **Carga:** 90 sessões por 8 horas; medir PSS, CPU parado, descritores abertos e processos sobrando.
- **App de verdade:** roteiro manual ou e2e, só com o ok para abrir janela.

## 7. Metas medidas

Medir hoje e depois, no mesmo roteiro.

- Memória do serviço e dos clientes não passa da do tmux.
- Atraso entre a saída e a tela: até 200 ms (o `OutputPump` lê nesse intervalo).
- Nenhum processo ou arquivo sobrando depois de fechar as abas.
