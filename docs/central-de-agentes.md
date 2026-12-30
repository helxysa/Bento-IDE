# Lateral de Workspaces e agentes

A lateral da tela do IDE mostra workspace › aba (com 2+ pastas, um grupo por pasta), com o mesmo nome e a mesma ordem da barra de abas. Substitui o antigo modal Central de Agentes.

## Agente
A sessão do Claude CLI do terminal nativo de uma aba: tmux `<sessão da aba>_claude`. Bolinha verde = Claude rodando. O chat próprio do Bento não entra aqui.

De onde vem: só metadados do tmux (`pane_title` para o título, `session_activity` para o "há X") e a árvore de processos (`ps`). Nada da saída do terminal é lido. A consulta é a cada 5 s, com a lateral aberta e a janela visível.

## Navegação
- O nome do workspace abre o último projeto usado nele; o nome da aba vai direto (e o da pasta, quando ela não tem aba). No workspace em que você já está, o nome abre e fecha a lista. A seta só abre e fecha, sem sair de onde está.
- Navegar pela lateral não liga nem desliga o CLI. Clicar num agente no Quadro liga.

## Limites
- Não distingue o que o agente está fazendo (trabalhando, aguardando, pedindo permissão).
- Criar, renomear e fechar aba continua na barra de cima.

## Quadro do workspace (Excalidraw)
O quadro é uma página que ocupa a janela inteira, separada da lateral. Para abrir:
- na primeira tela (grade de cartões), o botão **Quadro**, sempre visível no topo de cada cartão, abre o quadro daquele workspace;
- dentro da IDE, o botão de formas ao lado do botão Agentes abre o quadro do workspace aberto.

← Voltar leva de volta para onde estava; ao voltar para a IDE, ela reabre a aba ativa.

- Só aparecem os agentes do workspace do quadro: a página usa o mesmo `agents.list()` e o mesmo consulta da lateral, filtrados pelo id. Nada de outro workspace entra.
- O quadro é o Excalidraw livre: desenho, formas, conexões, texto, imagem colada.
- Toda aba do workspace aparece (agente ativo ou não) com o mesmo cartão da lista (`AgentNode`: ponto de status, título, "aba N · branch", "há X"), na fonte do app e sem ↗. Por baixo há um retângulo nativo invisível do Excalidraw (dá para arrastar, selecionar e redimensionar; a posição fica salva na cena); o cartão é um overlay HTML que acompanha rolagem e zoom.
- Cartão novo entra na linha do projeto, logo à direita do cartão mais à direita, no mesmo y, com 16 px de espaço. Projeto sem linha ganha uma nova abaixo das existentes, com o nome do projeto em cima (`text-zinc-500`, fonte do app).
- Cartões das versões antigas (retângulo com letra de mão, embeddable com ↗, texto do projeto) são trocados pelo novo ao abrir o quadro, no mesmo x/y.
- Clique sem arrastar num cartão abre a aba, pela mesma navegação da lista. Arrastar só move.
- Agente que encerrou continua no lugar, com o ponto cinza. Se a aba fecha, o cartão sai. Cartão apagado pela pessoa só volta se a aba for fechada e aberta de novo.
- O Bento só acrescenta, migra e tira cartões; nunca reposiciona o que a pessoa arrumou. Ao abrir, o quadro centraliza nos elementos.
- Salva sozinho, 0,8 s depois da última mudança, em `~/.config/bento/agent-boards/<workspaceId>.excalidraw` (ou `BENTO_AGENT_BOARDS_DIR`). Sem internet, o Excalidraw usa a fonte do sistema: as fontes dele vêm do CDN.

## Testes
`TmuxAgentProbe.integration.spec.ts` usa tmux real num socket temporário (sem janela) para validar claude ativo, claude encerrado e sem sessão.
`agentBoardScene.spec.ts` (filtro por workspace, toda aba aparece, cartão novo na linha do projeto com o quadro aberto e depois de reabrir, o que a pessoa arrumou fica, aba fechada sai), `agentBoardMigration.spec.ts` (cartões v1/v2 viram o novo no mesmo x/y), `JsonFileAgentBoardRepository.spec.ts` (um arquivo por workspace, 0600/0700, id inválido) e `AgentBoardUseCases.spec.ts`.

## Abas ao excluir workspace ou remover projeto
Antes de excluir um workspace ou remover um projeto, o Bento fecha as abas dele pelo mesmo caminho do "fechar aba": sessão tmux, `git worktree remove` e branch `bento/...` (na aba raiz, só o tmux). Se alguma worktree tiver alteração não commitada, nada é fechado nem removido, e aparece o erro `DIRTY_TABS_BLOCK_REMOVAL` com o nome das abas (feche-as, que o Bento pede confirmação, ou faça commit). Fechar o app não apaga nada: as abas voltam ao abrir.

## Caminho de arquivo no terminal do Claude (Ctrl+click)
Clicar num caminho que o Claude escreveu abre o arquivo no editor, na linha e coluna se houver (`arquivo.ts:12:5`). O Bento procura:
- no caminho absoluto ou em `~/`;
- na pasta da aba (raiz ou worktree) e no workspace;
- pelo fim do caminho nessas pastas;
- nas worktrees git do repositório, inclusive as que o Claude cria fora do projeto.
Se o arquivo existe em mais de um lugar, aparece uma lista (o mais recente primeiro). Se não existe, aparece um aviso "Arquivo não encontrado". O código fica em `bento-theia-extension/src/browser/terminalFileResolution.ts`.

## PDF e links externos
- `.pdf` aberto pelo explorador, pelo abrir rápido ou por um link do terminal abre como aba do editor, no visualizador de PDF do Chromium. O arquivo vem do `/file` do backend do Theia em streaming. Se o arquivo não existe ou não tem cabeçalho `%PDF`, a aba mostra o erro. A aba recarrega quando o arquivo muda.
- Ctrl+click em `http://` ou `https://` no terminal do Claude abre no navegador do sistema (o main valida a URL e usa `shell.openExternal`). Outros links não mudam.
