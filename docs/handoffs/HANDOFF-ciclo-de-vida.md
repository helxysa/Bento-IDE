# Handoff: Bento IDE, ciclo de vida das abas (memória e processos)

O Bento IDE é um app Electron (yarn workspaces em `/home/heloysa/Documentos/projetos/copacabana`) com:
- `packages/core-domain`: regras;
- `packages/desktop-shell`: main, preloads e renderer React;
- `packages/ide-workbench`: Theia, uma `WebContentsView` por aba.

Cada aba tem um worktree, sessões tmux e um Chromium headless. Numa sessão real a máquina ficou sem memória: 15 Claudes, 42 MCPs e 30 processos de Chromium acumulados. A Heloysa pediu que **fechar uma aba encerre tudo o que é exclusivo dela**, que órfãos sejam limpos e que a memória pare de crescer.

O diagnóstico e o plano completo (fases 1 a 6 do `/dev-workflow`, com código) estão em `../planos/PLANO-ciclo-de-vida.md`. **Nenhum código desta tarefa foi editado ainda.**

## Seu papel (não mude isso sozinho)
- Siga o fluxo `/dev-workflow` (skill `dev-workflow`). As fases 1 a 6 estão prontas no plano. Execute a fase 7 (T1 a T8, em ordem, marcando `[x]` no plano) e a fase 8 (3 passadas de validação).
- Ela já aprovou seguir **direto até o final**, sem parar para pedir aprovação do plano.
- **Nunca abrir janela** (Electron, e2e, Playwright com tela). Testes só unitários ou de integração headless/tmux (R23 em `docs/constitution.md`).
- Não commitar sem pedido. Nunca colocar atribuição ao Claude/IA em commit ou MR.
- Outra sessão mexendo nos mesmos arquivos: pare e pergunte; nunca desfaça mudança alheia (R26). Confira `git status` antes de começar.
- Respostas em português, curtas, sem tabelas; perguntas só com título + pergunta.
- Antes de dizer pronto: `yarn check:all`, `yarn build`, `yarn build:ide` e nenhum Chromium, `sleep` ou tmux de teste órfão (`ps`).

## Arquivos e comandos relevantes
- `../planos/PLANO-ciclo-de-vida.md`: fonte da verdade desta tarefa (fatos com `arquivo:linha`, regras C1 a C10, tarefas com código).
- `docs/constitution.md` e `CLAUDE.md`: regras. As mais sensíveis aqui:
  - 250 linhas úteis por arquivo; arquivo acima de 220 linhas não cresce; função até 60 linhas.
  - `listen` só com `'127.0.0.1'` literal na linha.
  - Todo use case e adaptador com teste.
  - Sem export sem uso.
  - Só flags oficiais do Claude CLI; `~/.claude*` intocado.
- Centrais:
  - `core-domain/src/features/task-tabs/application/CloseTaskTabUseCase.ts`
  - `desktop-shell/src/main/features/task-tabs/infrastructure/{ClaudeTerminalLauncher,TmuxCliSessionAdapter}.ts`
  - `desktop-shell/src/main/bootstrap/{MainContainer,buildClaudeTerminal,buildTaskTabs,buildBrowserPreview}.ts`
  - `desktop-shell/src/main/features/browser-preview/infrastructure/{BrowserPreviewRegistry,HeadlessBrowserProcess}.ts`
  - `desktop-shell/src/main/features/ide-mcp/infrastructure/IdeMcpRuntime.ts`
  - `desktop-shell/src/main/features/agents/infrastructure/TmuxAgentProbe.ts`
- Comandos (da raiz do repo):
  - `yarn check:all` (typecheck, lint, unitários, fitness)
  - `yarn build` e `yarn build:ide`
  - `npx vitest run <pasta>` para testes pontuais
  - `BENTO_MCP_FLOW=1 npx vitest run packages/desktop-shell/src/main/features/browser-preview` (fluxo MCP completo, fora do `check:all`)
- tmux real do Bento: `tmux -S /run/user/1000/bento-tmux/bento.sock ls`. Abas salvas: `~/.config/bento/tabs.json`.

## Decisões já tomadas (não re-perguntar)
- Limpeza automática na abertura do Bento: encerra sessões `bento_*` e `bento_*_claude` sem aba salva, e Chromium ou perfis órfãos.
- Claude parado em aba **hibernada** há 2h ou mais, sem spinner de trabalho no título: é encerrado e marcado; ao reabrir a aba, o Claude volta com `--continue` (flag oficial).
- Fechar a aba encerra `<aba>` e `<aba>_claude`, e mata a árvore inteira de processos do pane (MCPs inclusos), não só `tmux kill-session`.
- Chromium sob demanda: proxy TCP em `127.0.0.1:39300+portOffset` que sobe o Chromium na primeira conexão (porta interna 0 via `DevToolsActivePort`) e o desliga após 15 min sem tráfego e sem a aba Navegador assistindo.
- MCP do Playwright sem `npx @latest`: dependência fixa `@playwright/mcp@0.0.86` chamada via `node <cli.js>`.
- **Não implementar** o compartilhamento dos MCPs do usuário (gitlab, serena, aikido) nem o bloqueio do `playwright` do projeto via `--strict-mcp-config`: exigiria copiar configs com tokens de `~/.claude.json` (R18/R19). Só documentar a avaliação em `docs/ciclo-de-vida-das-abas.md` e deixar a decisão para ela.
- As sessões tmux continuam vivas quando o **app** fecha (de propósito, para manter as conversas). Só o fechamento da **aba** encerra.
- Testes novos: offsets de porta 1920 e 1930 (1940 a 1990 já em uso).

## Onde o trabalho está agora
- Fases 1 a 6 escritas em `../planos/PLANO-ciclo-de-vida.md`. T1 a T8 sem nenhum `[x]`.
- Limpeza manual feita na máquina nesta sessão: encerrados todos os Claudes, exceto a sessão de trabalho, os `probe*.cjs` (`kill -9` rodado por ela) e o Chromium de teste vazado.
- Sobraram 6 sessões tmux `bento_*_claude` órfãs, já sem Claude (só shell). A T3 vai limpá-las na próxima abertura do Bento; não é preciso mexer à mão.
- Trabalho anterior desta conversa, já no repositório:
  - aba Navegador no editor do Theia;
  - `.md` renderizado por padrão, com lápis para editar e quebra de linha padrão (`bento-theia-extension/src/browser/markdown/`).
  - Esse trabalho passou no typecheck e no lint da extensão, mas ainda não teve `yarn build:ide` nem foi visto na janela.

## Próximo passo
1. `git status` e ler `../planos/PLANO-ciclo-de-vida.md` inteiro.
2. Executar T1 → T8 na ordem. Pontos a conferir no caminho:
   - se `TaskTabRepository` tem `findAll` (T3);
   - o caminho real do bin do `@playwright/mcp` (T7; `yarn add` precisa de rede);
   - que o Chromium monta o `webSocketDebuggerUrl` com o `Host` do proxy (T6, suposição a confirmar no teste).
3. Fase 8: as 3 passadas e a entrega curta para a Heloysa. Inclua que ela precisa reiniciar o Bento para valer, e que o compartilhamento de MCPs ficou como decisão dela.
4. Atualizar a memória: `bento-navegador-integrado.md` e um novo `bento-ciclo-de-vida.md`.
