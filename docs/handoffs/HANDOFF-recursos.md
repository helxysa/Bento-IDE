# Handoff: tela "Recursos" (worktrees + containers Docker + ferramenta informativa para a IA)

O Bento IDE (este repositório, app Electron com Theia por aba) cria uma worktree por aba. Com muitas abas, a Heloysa perde a noção de quantas worktrees o projeto tem, quanto elas ocupam e, principalmente, de quais containers Docker estão rodando. O Claude de cada aba também tende a subir containers isolados por worktree, o que gasta muita memória. Esta entrega cria a tela "Recursos" e uma ferramenta do MCP que informa à IA o que já está rodando, para ela reaproveitar.

Gatilho: soft, contexto alto, chamada ~115. A sessão anterior parou antes de escrever código para não estourar o contexto.

## Seu papel (não mude isso sozinho)

- Respostas em português, curtas, sem tabelas. Perguntas só com título + pergunta, fluxo em passos curtos.
- Antes de mudar código, leia `docs/constitution.md`; antes de UI, `docs/system-design.md`.
- Toda entrega termina assim, sem esperar pedido (R24/R25, `CLAUDE.md`):
  1. `yarn check:all` + `yarn build` verdes (mais `yarn build:ide` se tocar no Theia).
  2. Commit em Conventional Commits, em inglês, **sem Co-Authored-By nem qualquer atribuição ao Claude**.
  3. `git push origin feat/ciclo-de-vida-das-abas`.
  4. Nova tag semver: a última é `v0.1.5`, então a próxima é `v0.1.6`. Rode `git tag v0.1.6 && git push origin v0.1.6`.
  5. Acompanhe o workflow "Release v0.1.6" pela API pública: `curl -s https://api.github.com/repos/helxysa/Bento-IDE/actions/runs?per_page=3`. O `gh` não está logado.
  6. Passe à Heloysa os passos de teste no app instalado (`~/Applications/Bento-IDE.AppImage`, que se atualiza sozinho).
- Não abrir janela de dev nem e2e; o teste é no app instalado (ver memória `feedback-release-e-testar-no-app`).
- Regra nova que dá para checar vira fitness test em `tests/fitness`. A última regra é R41/FF-31, então use R42/FF-32 em diante.
- Limites de código (o lint e o fitness pegam):
  - função com complexidade até 10 e até 60 linhas (componente `.tsx` até 120);
  - arquivo até 250 linhas úteis;
  - todo `*Adapter` com teste.
- Siga o fluxo da skill `dev-workflow`.

## Arquivos e comandos relevantes

- Modelo a imitar: a Central de Agentes.
  - `packages/core-domain/src/features/agents/` (use case + ports);
  - `packages/desktop-shell/src/main/features/agents/` (adapter `TmuxAgentProbe`, `ipc/AgentsIpcController.ts`);
  - `packages/desktop-shell/src/shared/contracts/agents-ipc.ts`;
  - `preload/index.ts` (bloco `agents:`);
  - `renderer/features/agents/components/AgentsCenterModal.tsx` (padrão visual do modal);
  - `renderer/features/task-tabs/components/AgentsButton.tsx`.
- O botão novo entra em `renderer/features/task-tabs/components/ClaudePanelActions.tsx`, ao lado de Agentes.
- Ferramentas do MCP do IDE ficam em `packages/desktop-shell/src/main/features/ide-mcp/application/tools/`, listadas em `IdeMcpTools.ts`.
  - O contexto da ferramenta (`ToolTypes.ts`) já tem `workspaceDirectory` e `projectDirectory`, que é a pasta vinculada.
  - Dependência nova (o adapter do Docker) chega pelo bootstrap (`bootstrap/buildClaudeTerminal.ts` → `IdeMcpRuntime` → `IdeMcpHttpServer`), como foi feito com `fileOrigin`.
- Orientação do Claude de cada aba: `packages/core-domain/src/features/tools-settings/domain/IdeGuidance.ts` (`buildIdeGuidance`, vai no `--append-system-prompt`).
- Peças já prontas:
  - Raiz do projeto de uma aba: `projectRootOf` (exportado em `main/features/task-tabs/index.ts`).
  - Checkouts de um ambiente com vários repositórios: `listEnvironmentCheckouts` em `main/shared/environmentDirectory.ts`.
  - Abas: `taskTabRepo.findAll()`; a entidade `TaskTab` tem `workspaceDirectory`, `branchName`, `projectId`, `tmuxSessionName` e `checkouts`.
  - Varredura de `/proc`: `main/features/browser-preview/infrastructure/liveMcpPorts.ts`.
- Docker:
  - Funciona sem sudo nesta máquina.
  - Containers do compose trazem os labels `com.docker.compose.project`, `com.docker.compose.service` e `com.docker.compose.project.working_dir`. Este último é a pasta de onde subiu e é a chave para ligar container a worktree/aba.
  - Exemplo real: os `tech-labs-*` apontam para `/home/heloysa/Documentos/projetos/fpf/techlabs-ideas/backend`.
- Comandos, rodados da raiz `/home/heloysa/Documentos/projetos/copacabana`: `yarn check:all`, `yarn build`, `yarn build:ide`.

## Decisões já tomadas (não re-perguntar)

- **Nome:** tela "Recursos" (inventário de recursos / resource monitor), aberta por um botão na barra de abas como Agentes, no padrão de modal "status line" do `docs/system-design.md`.
- **Uma tela só, com duas seções** (Worktrees e Containers). O container aparece ligado à worktree de onde subiu.
- **Escopo:** só o projeto atual, o da aba ativa. Sem seletor de projetos.
- **Worktree ocupa disco, não RAM.** A RAM é dos processos da aba (Claude/tmux, Theia, Chromium) e dos containers. Mostrar cada coisa com a medida certa.
- **Seção Worktrees:**
  - branch, aba que usa (ou "sem aba"), se tem alteração pendente;
  - disco sem contar links compartilhados (`node_modules`, `.venv` são symlinks);
  - RAM dos processos da aba;
  - total no topo, por exemplo "6 worktrees · 2,3 GB em disco · 1,8 GB de RAM".
- **Seção Containers**, ligados ao projeto pelo `working_dir` do compose:
  - agrupados por ambiente (worktree/aba, raiz do projeto, "fora de ambiente");
  - estado, saúde, tempo no ar, CPU e RAM (`docker stats --no-stream`), portas, reinícios;
  - volumes (tamanho, em uso ou órfão) e imagens;
  - alertas: mesmo serviço em mais de um ambiente (duplicado por worktree), container de worktree que não existe mais, volume órfão.
- **Ferramenta da IA entra já na fase 1:** `list_environment_resources` no MCP do IDE.
  - **É só um payload informativo, nunca impeditivo.** Responde o que já está up no projeto (serviços, portas, ambiente de origem) e recomenda reaproveitar. Se for preciso criar um container, a IA cria normalmente.
  - A orientação (`IdeGuidance.ts`) ganha uma linha: "antes de subir containers, consulte `list_environment_resources` e prefira reaproveitar os que já estão up; crie novos quando necessário."
- **Fases:**
  1. Só leitura: tela + alertas + ferramenta. Esta é a entrega agora.
  2. Ações com confirmação: parar/remover container, remover volume órfão.
  3. Histórico de consumo e limites.
- **Critérios de aceite da fase 1:**
  1. Lê só com a tela aberta, a cada poucos segundos. O disco (`du`) é calculado sob demanda e fica em cache. Nada roda com a tela fechada.
  2. Sem Docker (não instalado ou daemon parado), a seção mostra "Docker indisponível" e o resto funciona.
  3. Fase 1 não roda nenhum comando que muda container, volume ou worktree. Isso vira fitness test (lista fechada de subcomandos `docker` permitidos: `ps`, `inspect`, `stats --no-stream`, `system df`, `volume ls/inspect`, `image ls`).
  4. Testes unitários dos adapters (parse da saída do docker/du/ps com amostras reais) e integração com git de verdade; Docker de verdade só se disponível, com o teste pulado sem ele.

## Onde o trabalho está agora

- Nada da tela "Recursos" foi escrito ainda.
- Branch `feat/ciclo-de-vida-das-abas`, limpa. O último commit (Review sem binários) já foi enviado, com a tag `v0.1.5`.
- `v0.1.5`: o Review deixou de listar arquivos binários (sem diff de texto). O "aceitar tudo" ainda os inclui, porque age direto no git.
- `v0.1.4`, publicada e instalada no app da Heloysa (reiniciou às 19:08 de 14/12/2026), inclui:
  - abrir arquivo fora da aba pelo MCP (com origem e branch);
  - aviso "Navegador do Claude parou · reabrir";
  - lista "Modificados" por aba (só o que o Claude da aba mexeu, inclusive em outras worktrees, com commits).
- A Heloysa recebeu os passos de teste da v0.1.4 e ainda não deu retorno. Se ela relatar problema, isso vem antes da tela nova.

## Próximo passo

1. Ler `docs/constitution.md` e `docs/system-design.md`, depois o modelo da Central de Agentes listado acima.
2. Planejar pela skill `dev-workflow` e mostrar o plano curto à Heloysa antes de codar. Ordem sugerida:
   1. contrato IPC + DTOs;
   2. ports e use case no `core-domain`;
   3. adapters (`DockerCliResourcesAdapter`, disco/`du` com cache, RAM via `/proc` da árvore da sessão tmux da aba);
   4. IPC + preload;
   5. modal + botão;
   6. ferramenta MCP + linha na orientação;
   7. testes + fitness R42/FF-32.
3. Implementar, validar, commitar, push, tag `v0.1.6` e passar à Heloysa o roteiro de teste no app instalado. Exemplo de roteiro: abrir Recursos no projeto falcon, conferir worktrees, disco e RAM, subir um compose numa worktree, ver o container agrupado nela, e perguntar ao Claude da aba "que containers já estão rodando?".
