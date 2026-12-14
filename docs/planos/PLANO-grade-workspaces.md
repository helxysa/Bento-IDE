# Plano: primeira tela em grade de cartões

## Fase 1: pedido
Refazer a primeira tela (`WorkspacesOverviewPage`) como grade de cartões, um por workspace, compacta e responsiva:
- grade `repeat(auto-fill, minmax(280px, 1fr))`, de 1 a 4 colunas, sem media query;
- cartão com ícone, nome e contagem no topo; até 3 projetos em linhas compactas (nome + caminho curto) e "+N";
- Quadro visível; Vincular pasta e excluir só no hover/foco; branch e remover discretos na linha do projeto;
- manter Ctrl+K, Nova Workspace, clique no projeto abre a IDE, erros e confirmações, estado vazio e "sem resultado".

## Fase 2: pesquisa
- `WorkspacesOverviewPage.tsx` tinha 228 linhas úteis (baseline `large-files.json`) e a função acima de 120 (baseline `size-limits.json`). A lista de cartões com os handlers ficava dentro dela.
- `WorkspaceCard.tsx`: cabeçalho com Quadro, Vincular pasta e ✕ sempre visíveis. `ProjectPillList.tsx`: projetos em tiles de 3 colunas (`sm:`/`lg:`).
- A busca é a paleta (Ctrl+K, `SearchEverywhereModal.tsx:80` já tem "Nenhuma opção encontrada"). Não existe filtro na página, então não há filtro novo para testar.
- e2e (`tests/e2e/workspaces.e2e.spec.ts:56-90` e outros) clicam direto em `attach-project-*`, `delete-workspace-*`, `remove-project-*` e `configure-branches-*`. Se essas ações fossem para um menu "⋯", todos os e2e quebrariam.
- system-design: blocos `rounded-md`, borda `white/[0.08]`, fundo `#1b1d23`, `text-[11px]`/`text-[12px]`, `font-medium`, botões de ícone `h-6 w-6` e ícone 12; mono só em caminhos.

## Fase 3: causa
A página ocupava muito espaço: uma seção larga por workspace, com tiles de projeto em grade própria e três ações sempre à vista.

## Fase 4: regras
R27/FF-16 (page não cresce; componentes extraídos), R29/FF-18 (só cores da paleta), R30/FF-19, FF-15 (título sem mono), R23 (sem janela: harness headless).

## Fase 5: decisões
- Hover/foco em vez de menu "⋯". Os botões continuam no DOM com caixa real (opacity 0, posicionados fora do fluxo, logo à esquerda do Quadro), então os e2e seguem funcionando. Com Tab, `group-focus-within` mostra as ações.
- "+N" expande ali mesmo, com "Mostrar menos" para recolher. Abrir o workspace abriria o primeiro projeto, não o que ela procura.
- Workspace sem projeto: o próprio aviso é um botão "Vincular pasta".
- Caminho curto: só as duas últimas pastas (`…/projetos/boss`), com o caminho completo no `title`.
- Texto da confirmação de excluir workspace/remover projeto atualizado para dizer a verdade desde a rodada 3: as abas são fechadas (worktrees e branches `bento/...`); com alteração não commitada, nada é excluído; a pasta do projeto não é apagada. O erro de worktree suja continua no mesmo banner.

## Fase 6: tarefas
1. `model/workspaceCardModel.ts` (+ spec): `visibleProjects`, `projectCountLabel`, `shortPath`.
2. `ProjectPillList.tsx`: linhas compactas, "+N", aviso vazio clicável.
3. `WorkspaceCard.tsx`: cartão novo.
4. `WorkspaceGrid.tsx`: grade + handlers saídos da página.
5. Page: usa a grade, `max-w-7xl` (cabe 4 colunas); sai da baseline `large-files` (194 linhas).

## Fase 7: execução
Feito como acima. Mantidos os testids `workspace-card-*`, `project-pill-*`, `project-pill-list`, `attach-project-*`, `delete-workspace-*`, `remove-project-*`, `configure-branches-*`, `open-board-*` e `new-workspace-button`.

## Fase 8: validação
- Passada 1: typecheck e lint 0. Spec nova com 4 testes. Fitness 34/34 quando somo provisoriamente a entrada do `ProjectIdeShellPage` (de outra sessão; a baseline voltou ao que era). Unit e build: ver o relatório.
- Passada 2: harness headless com o `WorkspaceGrid` real:
  - 4, 2 e 1 colunas em 1400, 900 e 500 px;
  - ações escondidas sem hover e visíveis com Tab;
  - "+2" mostra os 5 projetos;
  - clique no projeto abre a IDE; ✕ pede confirmação;
  - nome sem truncar à toa. O navegador fechou.
- Passada 3: só cores da paleta, `rounded-md`, `text-[11px]/[12px]`, mono só no caminho; nada de chip ou badge.

Não verificado: a página inteira no Electron (paleta, modais, banner) e os e2e (precisam de janela).
