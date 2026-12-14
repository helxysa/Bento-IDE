# Plano: Ctrl+click em caminho no terminal do Claude abre o arquivo

## Fase 1: pedido
No terminal do Claude dentro da IDE (sessão `bento_boss2-0_1_2165_claude`), clicar num caminho (`app/mcp/tools/faturamentos_...ts`, `FaturamentoFormModal.datas.spec.ts`) só abre o "abrir rápido" do Theia com o nome digitado; o arquivo não abre.
Esperado:
- abrir o arquivo certo, indo para a linha/coluna se houver;
- funcionar na aba raiz e em aba com worktree, com caminho relativo e absoluto;
- erro claro se o arquivo não existir.

## Fase 2: pesquisa (arquivo:linha)
- O terminal é um `TerminalWidgetImpl` do Theia que roda `tmux attach`, com cwd = pasta da aba (`BentoClaudeTerminalContribution.ts:86-92`).
- Ctrl+click: `bento-frontend-module.ts:26` troca o `LocalFileLinkProvider` do Theia pelo `BentoTerminalLinkProvider`. A versão antiga, quando não achava arquivo nem pasta, fazia `this.quickInputService.open(match)`: é a caixa que ela viu.
- Achar o arquivo era o `isValidWorkspaceFile` do Theia 1.77 (`node_modules/@theia/terminal/src/browser/terminal-file-link-provider.ts:204-226`):
  - só busca (`searchService.find`, `fuzzyMatch`, `limit: 1`) em cwd + raízes do workspace;
  - nunca tenta `cwd/caminho` direto no disco;
  - o único resultado precisa terminar no termo (regex montada com o texto, sem escape).
- A busca compara o termo com o caminho **relativo** a cada raiz (`file-search-service-impl.ts:107-109`). Caminho absoluto nunca casa.
- tmux: o pane `bento_boss2-0_1_2165_claude` está em `.../boss/boss2.0` (raiz, Aba 1), não numa worktree do Bento.
- Os arquivos clicados não existem no boss2.0:
  - `FaturamentoFormModal.datas.spec.ts` só existe em `.../boss/boss2.0-wt/mcp-45236-dev/frontend/src/components/contract/`;
  - `app/mcp/tools/faturamentos_*.ts` existe em `boss2.0-wt/*/backend/` e nas worktrees `bento/aba-*`.
  - `git worktree list` do boss2.0 tem 40 worktrees. O Claude cria as dele em `boss2.0-wt/<tarefa>`, fora da pasta do projeto, e escreve os caminhos relativos a elas (ou a `backend/`).

## Fase 3: causa
O link só procurava na pasta do terminal e no workspace aberto, e só pela busca aproximada com 1 resultado. O Claude escreve caminhos relativos à worktree em que ele está trabalhando (fora do projeto) ou a uma subpasta. Sem achar, caía no "abrir rápido".
A worktree do Bento não era a causa no caso dela (a aba é a raiz). Mesmo assim, a correção cobre aba com worktree.

Reprodução sem janela (`node` + `rg`, o mesmo motor da busca do Theia), na pasta real dela. Com a lógica antiga:
- `FaturamentoFormModal.datas.spec.ts` → abrir rápido;
- `app/mcp/tools/faturamentos_buscar.ts:12` → abrir rápido;
- `/etc/hostname` → abrir rápido;
- `nao/existe.ts` → abrir rápido.

## Fase 4: regras
R23 (sem janela), R25 (`build:ide` porque toca no Theia), R27 (lint de complexidade ≤ 10), R30. Sem serviço backend novo: tudo pelo `FileService` e `FileSearchService` que o Theia já tem.

## Fase 5: estratégia
Resolver puro (`terminalFileResolution.ts`), com o disco vindo por uma porta. Ordem:
1. absoluto ou `~/`: só ele (abre mesmo fora do workspace);
2. relativo direto em pasta da aba / raízes do workspace;
3. busca pelo fim exato do caminho nessas pastas (Claude escreveu relativo a `backend/`);
4. a mesma busca nas worktrees git do repositório, lidas de `.git/worktrees/*/gitdir` (também de dentro de uma worktree, pelo `gitdir:` do arquivo `.git`).

Depois:
- um candidato abre direto, na linha/coluna;
- vários: lista para escolher, o mais recente primeiro;
- nenhum: tenta pasta (como antes); senão aviso "Arquivo não encontrado: X. Procurei na pasta da aba, no workspace e nas worktrees git do projeto.".

## Fase 6: tarefas
1. `terminalFileResolution.ts` + spec (10 testes: linha:coluna, relativo, worktree da aba, absoluto e `~/`, subpasta com fim exato, o caso dela (worktree do Claude), vários candidatos por data, inexistente, worktrees vistas da raiz e de uma worktree).
2. `BentoTerminalLinkProvider.ts`: `openTarget`/`openFile`/`pickCandidate`/`diskPort`; sem o fallback para o abrir rápido.

## Fase 7: execução
Feito. A detecção do link (regex do Theia) não mudou; mudou só o que acontece no clique.

## Fase 8: validação
- Passada 1: typecheck e lint 0. Unit 204/205 (a falha é a antiga, porta 41240). Fitness 34/34 com a entrada provisória do `ProjectIdeShellPage` (de outra sessão). `yarn build` e `yarn build:ide` ok; o `bundle.js` tem a correção.
- Passada 2: reprodução na pasta real dela com o resolver compilado:
  - `FaturamentoFormModal.datas.spec.ts` → o arquivo em `boss2.0-wt/mcp-45236-dev` (0,5 s);
  - `app/mcp/tools/faturamentos_buscar.ts:12` → 12 candidatos, linha 12;
  - `frontend/...FaturamentoFormModal.vue:40:3` → direto, linha 40;
  - `/etc/hostname` → abre;
  - inexistente → vazio, e a IDE mostra o aviso.
- Passada 3: nada de serviço novo, sem escrita em disco, a busca respeita `.gitignore`. O caminho do arquivo só vai para o editor e para o aviso.

Não verificado
- O clique no Theia de verdade, dentro do Electron: abrir o editor, a lista de escolha e o aviso.
- Quanto demora a busca nas 40 worktrees de dentro do Theia. Pelo `rg` direto foi 0,5 s.
- Arquivos ignorados pelo `.gitignore` não aparecem na busca (passos 3-4); pelo passo 1/2 abrem.

Achado à parte (não corrigido)
- Fechar a aba mata a sessão tmux da aba, mas não a `<sessão>_claude`. Há sessões `bento_boss2-0_2_1e75_claude` e `bento_boss2-0_3_3459_claude` ainda vivas, em worktrees já apagadas.
