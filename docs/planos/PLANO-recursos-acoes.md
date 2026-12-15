# Plano: ações na tela Recursos (v0.1.9)

## Fase 1 - Pedido
A tela Recursos passa a agir: liga/desliga container (stop/start do mesmo container, volumes intactos), apaga worktree sem aba, apaga volume livre, e a lista se atualiza sozinha por `docker events` enquanto a tela está aberta. A ferramenta MCP continua só leitura.

Fora do escopo: remover container, imagem ou rede; parar o compose inteiro; ações pelo MCP; histórico de consumo (fase 3).

Decisões dela (15/12):
- D1 worktree suja: confirmação com aviso e `force` (sem force, nunca apaga: R20).
- D2 nunca apagar a raiz nem worktree com aba aberta (com aba, o caminho é o X).
- D3 volume em uso por container ligado: bloqueado (desligar antes).
- D4 MCP `list_environment_resources` continua só informativo.

## Fase 2 - Pesquisa
- Leitura hoje: `GetProjectResourcesUseCase.execute` (core-domain/.../application/GetProjectResourcesUseCase.ts:60) junta inventário git, du, RAM e `DockerGateway.snapshot`.
- Docker: `DockerCliResourcesAdapter` (main/.../infrastructure/DockerCliResourcesAdapter.ts:13) com lista `READ_ONLY_DOCKER_COMMANDS` e `execFile` sem shell; volumes com cache de 60 s (:58) — por isso volume novo demora a aparecer.
- Grupos e volumes do projeto: `buildDockerResources` (domain/ContainerLinking.ts:157); container "outside" não é do projeto.
- Worktree: `GitCliWorktreeAdapter.remove` (task-tabs, :143) faz `worktree remove --force` e `branch -D` — apaga a branch; aqui não vamos apagar a branch (sem aba não há checagem de commits não compartilhados).
- Ambiente com vários repositórios: `listEnvironmentCheckouts` / `removeEnvironmentIfEmpty` (main/shared/environmentDirectory.ts:70,79).
- UI: `ResourcesModal`, `WorktreesSection`, `ContainersSection`; hook `useProjectResources` lê a cada 4 s.
- Eventos main→renderer: padrão `subscribe` no preload (preload/index.ts:205).
- Fitness: FF-32 (tests/fitness/security.fitness.spec.ts:128) proíbe escrita; FF-23 exige spec com o nome de todo UseCase/Adapter; FF-22 nomes.
- Docker existe na máquina (`/usr/bin/docker`).

## Fase 3 - Causa
n/a (feature). Observação: a lista já relê a cada 4 s; o atraso real em "ambiente novo" vem do cache de volumes de 60 s. Evento do Docker zera esse cache e pede releitura na hora.

## Fase 4 - Regras
- C1 R1/R5: regra no core-domain, adaptador em infrastructure, IPC chama use case.
- C2 R13: IPC com zod `.strict()` e `IpcResponse`.
- C3 R20: worktree suja só com `force`.
- C4 R42 (reescrita): Docker só pelo adaptador, lista fechada (ps, inspect, stats --no-stream, system df, volume ls/inspect, image ls, events, start, stop, volume rm), sem shell; o main confere que o alvo é do projeto da aba; MCP só lê; `docker events` só com a tela aberta.
- C5 R8/R27: arquivos ≤ 250 linhas, funções ≤ 60 (componente ≤ 120).
- C6 R34/R11: teste para cada use case e adaptador; integração real com Docker.
- C7 R21/R37/R38 + system design: botões ícone `h-6 w-6`, `HIT_AREA_ICON`, `FOCUS_RING`, sem transition; chave liga/desliga `SwitchToggle` sem texto; confirmação no padrão status line.
- C8 R22: textos em português.
- C9 R24/R25: check:all + build, commit, push, tag v0.1.9.

## Fase 5 - Estratégia
- A (escolhida): três use cases de ação (`ToggleContainerUseCase`, `RemoveVolumeUseCase`, `RemoveWorktreeUseCase`) que reaproveitam `GetProjectResourcesUseCase` para validar posse, + `WatchDockerChangesUseCase` (contagem de quem observa, debounce). O mesmo adaptador do Docker ganha start/stop/volume rm/events.
- B: um `ManageResourcesUseCase` com tudo: arquivo grande, mistura regras.
- C: validar posse no IPC: viola R5.
A cumpre R5 e reaproveita a leitura que já agrupa por projeto; custo: uma leitura extra (~1-2 s) por ação, aceitável. Reversão: reverter o commit; nada muda em dado salvo.

## Fase 6 - Tarefas
T1 core-domain: portas `DockerControlGateway`, `DockerEventsGateway`, `WorktreeRemovalGateway`; volume ganha `inUseByRunning`; use cases + specs.
T2 main: adaptador Docker (lista nova, start/stop/volume rm/events, nome validado por regex), `GitWorktreeRemovalAdapter` (`worktree remove` só com `--force` se pedido; não apaga branch; ambiente de vários repositórios), specs.
T3 IPC: canais `start`, `stop`, `removeVolume`, `removeWorktree`, `watch`, `unwatch`, evento `changed`; controller com zod; preload; bootstrap.
T4 UI: chave na linha do container, lixeira na worktree (só sem aba e não raiz) e no volume (desabilitada se em uso por container ligado), modal de confirmação status line, hook de ações, hook escuta `changed`.
T5 integração real: alpine + volume, desligar, religar, dado intacto, limpar.
T6 fitness e constitution: FF-32 nova lista; R20 no use case; MCP só com `list_environment_resources`; R42 reescrita.
T7 validação, commit, push, tag v0.1.9, memória.

Rastreio: ligar/desligar → T1,T2,T3,T4,T5; apagar worktree → T1,T2,T3,T4; apagar volume → T1,T2,T3,T4; atualiza sozinha → T1,T2,T3,T4; segurança → T2,T3,T6; testes → T1,T2,T5,T6; entrega → T7.
