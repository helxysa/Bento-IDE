---
name: bento-abas
description: Use quando pedirem uma aba nova do Bento ou uma worktree/branch, como "abre uma aba nova pra X", "joga isso numa aba", "manda pra outra aba", "cria uma worktree/branch pra tarefa Y", "investiga isso em paralelo", para tarefa longa ou que precisa de navegador, editor ou quadro próprios, ou para saber "quantas abas tenho abertas" e o que roda nelas. Diz qual ferramenta do MCP bento-ide usar (list_tabs, open_tab, create_worktree ou subagente) e traz as chamadas prontas.
---

# Abas e worktrees no Bento

Use as ferramentas `mcp__bento-ide__list_tabs`, `mcp__bento-ide__open_tab` e `mcp__bento-ide__create_worktree`. Não é preciso descobrir mais nada: o esquema está aqui.
Sem essas ferramentas (Claude aberto fora do Bento IDE), diga em uma linha que abas e worktrees do Bento só existem dentro dele.

## Qual usar
- "quais abas tenho", "o que está rodando", antes de abrir aba (para não repetir uma que já existe) → `list_tabs` (só lê).
- "abre uma aba", "joga numa aba", "em paralelo" com acompanhamento → `open_tab`.
- Tarefa longa ou com navegador/editor/quadro próprios, sem pedido de aba → ofereça a aba em uma linha; só abra com o sim.
- "cria uma worktree/branch pra Y" e seguir trabalhando aqui → `create_worktree`.
- Branch nova e o trabalho noutra aba → um `open_tab` com `folder: "new_worktree"` (uma chamada só).
- Pesquisa rápida que só volta com texto (ler código, achar onde está) → subagente, nunca aba.

## folder do open_tab
- `same` (padrão): mesma pasta desta aba, sem branch nova (revisar, testar, rodar em paralelo). As duas abas mexem nos mesmos arquivos: não ponha as duas editando o mesmo arquivo.
- `worktree` + `worktree`: caminho de uma worktree desta aba (o `directory` que o `create_worktree` devolveu).
- `new_worktree` + `branch` (opcionais `base`, `repositories`, `skip_folders`): tarefa isolada; o Bento cria a worktree antes de o Claude da aba nascer.

## Chamadas prontas
```json
list_tabs {}
list_tabs {"all": true}
open_tab {"title": "Investigar login lento", "prompt": "<pedido completo>"}
open_tab {"title": "Pix", "prompt": "<pedido completo>", "folder": "new_worktree", "branch": "feat/pix"}
open_tab {"title": "Testes do pix", "prompt": "<pedido completo>", "folder": "worktree", "worktree": "/caminho/devolvido/worktrees/pix"}
create_worktree {"task": "pix"}
create_worktree {"task": "pix", "branch": "feat/pix", "base": "develop"}
```
- `title` ≤ 40 caracteres; `prompt` ≤ 8000; `task`/`branch`/`base` ≤ 100.
- `task` vira a pasta `<projeto>/worktrees/<task>` e, sem `branch`, o nome da branch. Branch ou pasta que já existe é recusada.
- `repositories` (pasta mãe, até 3, caminho relativo): sem ele valem os marcados na aba.
- `skip_folders` (até 10): só se pedirem para não baixar pastas pesadas.
- `list_tabs`: `current` é esta aba, `visible` a da tela; `claude` running/exited/absent; `cmds` = terminais de comando vivos. `all` = todos os workspaces da pessoa; até 50 abas.

## O prompt da aba nova
O Claude de lá não vê esta conversa. Escreva o pedido inteiro:
- objetivo em uma frase;
- arquivos, telas, portas, comandos e o que já se sabe (erro, hipótese);
- critério de pronto (o que entregar: teste verde, commit, resumo);
- limites (não fazer push, não mexer em X).

## Limites
- Uma aba por chamada, e só quando pedirem. Nunca repita o `open_tab` para o mesmo pedido.
- A aba abre em segundo plano: a pessoa continua aqui e acompanha entrando nela. Não fique consultando a aba nova (nem com `list_tabs` em loop: ele não mostra a tela).
- `same` divide a pasta; worktree é isolada.
- Fechar a aba apaga a worktree e a branch que o Bento criou para ela (worktree com mudanças pede confirmação).
- Se a resposta disser que o Claude não subiu, avise: ele abre quando a pessoa entrar na aba.

## Não faça
- `git worktree add` pelo Bash: é negado; a do `create_worktree` já vem com `.env`, links e aparece na barra.
- Chamar a mesma ferramenta de novo para o mesmo pedido.
- Abrir aba para pesquisa que um subagente resolve.

Depois de chamar, responda em uma linha: nome da aba (ou pasta e branch da worktree).
