---
name: bento-quadro
description: Use quando pedirem algo no Quadro (Excalidraw) do Bento, como "anota no quadro", "põe um to-do no quadro", "desenha o fluxo de X", "faz um post-it por item", "o que tem no quadro?", "apaga/corrige o card Y do quadro" ou "limpa o quadro". Diz qual ferramenta do MCP bento-ide usar (write_on_board, draw_flow_on_board, read_board, erase_from_board), qual format escolher e traz as chamadas prontas.
---

# Quadro do Bento

Regra do projeto vence: se o CLAUDE.md, uma skill ou um hook do projeto define o fluxo (quando abrir aba, base, nome de branch, esperar ok, review), siga o projeto; esta skill só diz como chamar as ferramentas do Bento.
O Quadro é o Excalidraw do workspace da aba. Mexa nele só por `mcp__bento-ide__write_on_board`, `mcp__bento-ide__draw_flow_on_board`, `mcp__bento-ide__read_board` e `mcp__bento-ide__erase_from_board`.
Sem essas ferramentas (Claude fora do Bento IDE), diga em uma linha que o Quadro só existe dentro dele.

## Qual usar
- Lembrete, nota corrida, to-do, lista de itens, fluxo só com texto → `write_on_board` (você manda texto; caixas, setas e posição o Bento monta).
- Fluxo com print de cada tela, ou com setas fora da ordem → `draw_flow_on_board`.
- Gravou um vídeo e quer o fluxo junto → `finish_recording` (skill bento-fluxos-e-gravacao), não as duas.
- "O que tem no quadro?", achar um item → `read_board`, com `filter` quando souber o termo.
- Corrigir ou tirar algo → `erase_from_board` com `filters` e, se for corrigir, `write_on_board` de novo.

## format do write_on_board
- `text`: texto corrido, sem caixa (lembrete). `checklist`: "- [ ]" e "- [x]" viram ☐/☑, sem caixa (to-do).
- `list`: um cartão com a lista (marcador e número preservados). `note`: um cartão com o texto todo.
- `notes`: um post-it por item de cima (subitens vão juntos), até 24.
- `flow`: caixas ligadas por setas: "A -> B", "A -[rótulo]-> B", "Nome: detalhe". Só se pedirem fluxo.
- `auto` ou sem format: seta vira `flow`, caixinha vira `checklist`, o resto `text`.

## Chamadas prontas
```json
write_on_board {"text": "- [ ] revisar PR\n- [x] subir banco", "title": "Hoje", "format": "checklist"}
write_on_board {"text": "Login -> Painel\nPainel -[sair]-> Login", "title": "Fluxo de login", "format": "flow"}
write_on_board {"text": "- Ideia A\n- Ideia B\n  - detalhe", "format": "notes"}
draw_flow_on_board {"title": "Cadastro", "steps": [{"id": "p1", "label": "Formulário", "image": ".bento/gravacoes/form.png"}, {"id": "p2", "label": "Sucesso"}]}
draw_flow_on_board {"title": "Pix", "steps": [{"id": "a", "label": "Carrinho"}, {"id": "b", "label": "Pix"}], "links": [{"from": "a", "to": "b", "label": "pagar"}]}
read_board {"filter": "login"}
erase_from_board {"filters": ["Fluxo de login"]}
erase_from_board {"all": true}
```
- `text` ≤ 8000; `title` ≤ 120 (ou "# " na 1a linha); `filter` ≤ 60.
- `steps` 1 a 24 (`id` ≤ 64, `label` ≤ 80, `description` ≤ 240); `image` é PNG/JPEG dentro da pasta da aba.
- Sem `links`, os passos ligam na ordem. `filters`: 1 a 20 termos de 2 a 120 caracteres; mande `filters` ou `all`, nunca os dois.

## Limites
- Escrever sempre acrescenta abaixo do que já existe: nada é apagado sem `erase_from_board`.
- `erase_from_board` tira os itens que contêm algum termo, com as setas deles; o resto fica. Use termos específicos (título do bloco).
- `all: true` limpa o quadro inteiro: só quando pedirem com essas palavras.
- `read_board` sem `filter` traz tudo (pode vir `truncated`); com filtro gasta menos.
- O projeto registra tarefas e decisões noutro lugar (card, issue, doc): o quadro é rascunho da pessoa e não substitui esse registro.

## Não faça
- Abrir, ler ou editar o arquivo `.excalidraw` direto.
- Escrever de novo para corrigir sem apagar antes (duplica).
- Usar `flow` para lista ou to-do, ou `draw_flow_on_board` sem prints quando `write_on_board` resolve.

Depois de chamar, responda em uma linha o que ficou no quadro.
