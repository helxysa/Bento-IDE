# Revisão: lista completa, diff real, ordem em que o Claude tocou e alvos de clique maiores

## 1. Entender
- A Revisão precisa mostrar todo arquivo mudado na aba, com exatamente o que entrou e saiu, mesmo quando a IA usa Write (reescreve o arquivo inteiro). Write não é problema; a Revisão é que precisa ser confiável.
- Do lado de cada arquivo vai o número da ordem em que a IA o tocou pela primeira vez.
- "Área clicável maior": interpretei como a tela de Revisão (lista, ✕ ✓ ✓✓, fechar, "+" do diff, resumo "3 +176 −6"). Se era outro lugar, é só dizer.

## 2. Investigar (como era, arquivo:linha antes da mudança)
- Lista: `GitWorktreeDiffAdapter.ts:122-145`, `git status --porcelain --untracked-files=all`, lido linha a linha (`parsePorcelainLine`, :34-46). Só fica o que mudou no worktree; o que está só no índice (✓ = `git add`, :89-91) sai da lista.
- Arquivo binário (pela extensão ou com NUL) e arquivo com mais de 512 KB: `buildSnapshot` devolvia `null` (:152-158, :169-171), ou seja, o arquivo sumia da lista e da soma.
- Base do diff: `git show HEAD:<arquivo>` (:203).
- Diff: `diffLines(antes, depois)` sem tratar fim de linha (`JsDiffLineCalculatorAdapter.ts:19,42`). O resultado era o arquivo inteiro, linha a linha.
- Tela: `DiffReviewModal.tsx:13,79-85` desenhava `lines.slice(0, 1500)` do arquivo inteiro, com o aviso "Mostrando as primeiras 1500 de N linhas".
- Diff do arquivo aberto: carregado uma vez ao selecionar (`useCodeReviewController.ts:75-92`); a lista é vigiada a cada 1,5 s (:25, :51-73), mas o diff aberto não era recarregado.
- Ordem: `TurnDiffSummary.ts:25-26`, pela data de modificação (a última, não a primeira). O número era a posição na lista (`ReviewFileList.tsx:22`).
- Clique: só o nome era botão (`ReviewFileList.tsx:24-34`); botões de ícone com 24 px e `gap-1` (`ReviewActions.tsx:19`, :48); "+" do diff com 16 px (`DiffLineRow.tsx:52`); resumo com `h-5` (`FilesChangedReviewCard.tsx:58`).

## 3. Causa-raiz (reproduzida num git temporário)
Fixture com: arquivo de 2257 linhas mudado na linha 2240 (como o `monthly_reports_controller.ts` do print), arquivo CRLF regravado em LF, `relatório mensal.ts`, arquivo de 600 KB, binário, apagado e pasta nova não rastreada.
- Mudança escondida: o diff era o arquivo inteiro cortado em 1500 linhas. A mudança na linha 2240 ficava depois do corte, por isso apareciam só os imports sem destaque, embora a lista dissesse +20 −5. Causa principal do print.
- Arquivos sem as mudanças ou fora da lista:
  - (a) caminho com acento ou espaço: o `git status` sem `-z` devolve `"relat\303\263rio mensal.ts"` (confirmado na fixture); o diff saía vazio e o ✓/✕ falhava.
  - (b) binário e >512 KB sumiam da lista e da soma.
  - (c) Write que só troca CRLF por LF pintava o arquivo inteiro como mudado.
  - (d) o diff aberto ficava preso na versão de quando foi aberto, enquanto a IA continuava mexendo.
- Write com o mesmo conteúdo: o git não lista (confirmado). Não era causa.
- Base errada: `HEAD` mostrava de novo o que já tinha sido aceito, quando o arquivo era aceito e depois mudado outra vez.

## 4. Decisões
- Ordem: hook oficial `PostToolUse` (Write|Edit|MultiEdit|NotebookEdit) no mesmo `--settings` da memória. Ele grava só "<ms>\t<caminho>" num registro do Bento por pasta de aba (`<config>/review-touches/<hash>.log`, 0600).
  - Por que não o transcript do Claude: ele tem o conteúdo da conversa (R18, e o Bento promete não ler o terminal).
  - Por que não o mtime: dá o último toque, não o primeiro, e não separa "fora da IA".
  - O registro é zerado quando a aba fica sem mudanças (sessão nova de revisão).
  - Sem registro (sessão aberta antes do ↺, ou mudança feita fora do Claude): o arquivo vai para o fim, sem número (`·`), pela data.
- Base: o índice (`git show :arquivo`; sem índice, `HEAD`). Assim o ✓ não se perde: o que foi aceito não volta como mudança. Commit feito dentro da aba sai da Revisão (já não é mudança do worktree), igual a antes.
- Fim de linha: CRLF/LF não conta (`stripTrailingCr`). Espaço no fim da linha conta, porque é mudança de verdade. Arquivo listado sem mudança real aparece com "Sem alterações reais".
- Corte: só o contexto igual é recolhido ("⋯ N linhas sem mudança", clique abre). Toda linha alterada aparece, com 3 linhas iguais em volta, sem limite de quantidade. Abre no topo, que já é o primeiro trecho alterado.

## 5. Mudança
- Main:
  - `gitPorcelain.ts`: `-z`, renomeado, pendente, tipo.
  - `GitWorktreeDiffAdapter.ts`: base no índice; binário e grande entram como "sem diff de texto"; `maxBuffer` 16 MB.
  - `JsDiffLineCalculatorAdapter.ts`: CRLF.
  - `FileTouchLogAdapter.ts`: hook, leitura e limpeza do registro.
  - `ClaudeTerminalLauncher.ts`: um só `--settings` com memória e hooks.
  - Bootstrap: `buildClaudeTerminal`/`buildCodeReview`.
- Core: `FileDiffStat` (`unreviewable`, `firstTouchedAtMs`, `touchCount`, `withTouch`); `TurnDiffSummary` (tocados primeiro, pela primeira vez; depois por data); port `FileTouchLog`; `BuildTurnDiffSummaryUseCase` lê o registro e zera numa sessão nova.
- Renderer:
  - `model/diffSegments.ts` + `DiffBody.tsx`: trechos abertos e contexto recolhido.
  - `useCodeReviewController.ts`: recarrega o diff aberto quando a lista mostra que ele mudou.
  - `model/touchOrder.ts` + `ReviewFileList.tsx`: número, ×N, `·` para desconhecido.
- Alvos de clique:
  - `shared/ui/hitArea.ts` (área transparente de 32 px, `FOCUS_RING`).
  - Linha inteira da lista clicável; ✕/✓ com `stopPropagation` e `gap-2`.
  - ✕ ✓ ✓✓, lote e fechar com 32 px.
  - "+" do diff com 32 de largura (altura limitada à linha de 20 px, para não pegar a linha vizinha).
  - Resumo "3 +176 −6" e botão de abrir com 32 px; "⋯ linhas sem mudança" com `min-h-8`.
- Regra nova: R37 / FF-26 (botão pequeno da Revisão tem `HIT_AREA_*` e `FOCUS_RING`); system-design atualizado.

## 6. Testes
- `reviewFixture.integration.spec.ts` (git real, 4):
  - lista completa (novo, apagado, não rastreado em pasta, acento, binário, >512 KB) e soma igual ao cabeçalho;
  - arquivo de 2257 linhas: só a linha 2240 como mudança;
  - aceito e mudado de novo: só a mudança nova;
  - ordem pelo registro, desconhecido no fim, sessão nova limpa o registro.
- `FileTouchLogAdapter.spec.ts` (4): o hook roda de verdade em `sh` com o JSON do Claude e grava só o caminho (o conteúdo do Write nunca entra), 0600, NotebookEdit, ignora Bash, registro por aba, primeira vez/contagem.
- `gitPorcelain.spec.ts` (4), `diffSegments.spec.ts` (4; inclui mudança na linha 2240 de 2257 e arquivo novo de 5000 linhas sem corte), `touchOrder.spec.ts` (2), `TurnDiffSummary.spec.ts` (+2), `ClaudeTerminalLauncher.spec.ts` (+2).

## 7. Fora / não verificado
- Não verificado na janela (sem ok para abrir Electron): visual da lista, áreas de clique e o diff recolhido.
- Não verificado ao vivo: o Claude 2.1.341 rodando o hook vindo do `--settings` (o comando foi testado em `sh` com o formato documentado do payload). Política `disableAllHooks` na conta desligaria a ordem; a lista continua completa.
- Sessões já abertas só passam a registrar depois do ↺.
- Arquivo tocado e depois devolvido ao original não aparece (não é mudança).
- Se o Claude commitar dentro da aba, os arquivos commitados saem da Revisão (a base continua sendo o índice/HEAD da aba).
