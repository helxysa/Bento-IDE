# Medir a fluidez da IDE - plano de implementação (revisado)

> Execução: superpowers:executing-plans, uma tarefa por vez, com TDD.

**Objetivo:** o diagnóstico mostrar, por configuração de tela, quanto a IDE demora para responder dentro dela, para escolher a otimização do terminal em tela larga e comparar X11 com Wayland.

**O que a medida não é:** não vê o compositor nem o monitor. É "até o quadro da IDE", não o atraso real até a tela.

## Os quatro itens aprovados

1. Terminal em tela larga: a mudança vem depois, com os dados daqui (colunas, linhas, WebGL ou DOM).
2. Medir a fluidez: este plano.
3. Wayland: este plano grava o backend; para comparar, abrir o AppImage com `--ozone-platform=wayland` num terminal.
4. Navegadores de teste: só encerrar se o teste da outra sessão tiver acabado; conferir de novo na entrega.

## Restrições

- IPC e log levam só números e rótulos fixos; nunca tecla, texto, caminho ou URL (R18). R64 é atualizado.
- R7: o contrato novo é só do preload da view; a extensão repete o tipo, e um spec confere as chaves dos dois.
- R27: arquivo acima de 220 linhas não cresce.
- 1 entrada de log por relatório e no máximo 1 a cada 5 min **no app inteiro** (imposto no main): 600 entradas duram mais de 2 dias.
- Sem janela (R23). Sem laço permanente de `requestAnimationFrame`. Ponte ausente não faz nada; erro não sobe.

## Formato

`FluencyReport`: `paintP95Ms?`, `paintN`, `echoP95Ms?`, `echoN`, `longTaskMaxMs?`, `longTaskN`, `viewWidth`, `viewHeight`, `dpr`, `cols?`, `rows?`, `webgl?` (0 ou 1).
O main acrescenta `hz`, `scale`, `backend` (`wayland` | `xwayland` | `x11` | `native`).

## Regras de medida

- Começo em `event.timeStamp` (inclui a fila de entrada).
- Ignora `repeat`, modificadora sozinha, composição de acento (`isComposing`, `Dead`) e view escondida.
- Fora do terminal: dois quadros depois da tecla (`paint`).
- No terminal com foco (`activeElement` dentro do `widget.node`): `onData` → `onWriteParsed` → `onRender` (`echo`). Sem resposta em 2000 ms, descarta. Várias teclas antes do redesenho contam uma, pela primeira.
- `longtask` só 10 s depois do layout pronto e com a view visível. Pintura e travamento nunca são descartados por serem altos (teto de 60000).
- p95 só com 20 amostras ou mais; as contagens vão sempre.
- Envia a cada 5 min e ao esconder a view, respeitando o intervalo. Até 500 amostras por tipo.
- `widget.term` ausente: um `console.warn` e segue sem eco (R55).

## Tarefas

### Tarefa 1: contrato, canal e log (desktop-shell)
Arquivos: criar `shared/contracts/fluency-ipc.ts`, `main/features/diagnostics/ipc/FluencyIpcController.ts` + spec, `core-domain/src/features/diagnostics/domain/DisplayBackend.ts` + spec; modificar `preload/ideView.ts`, `main/bootstrap/buildTaskTabs.ts` (remetente por `viewPool.tabIdForWebContents`).
- [ ] Testes: recusa remetente que não é view de aba, campo extra, texto, negativo; aceita parcial; segundo relatório antes de 5 min é ignorado; grava uma entrada `scope: 'fluency'` com os campos do main.
- [ ] Testes do backend: `--ozone-platform=wayland|x11` vence; senão `--ozone-platform-hint` e depois `ELECTRON_OZONE_PLATFORM_HINT` (`wayland` ou `auto` em sessão Wayland dá `wayland`); sessão Wayland sem isso dá `xwayland`; Linux X11 dá `x11`; fora do Linux `native`.

### Tarefa 2: resumo na tela (renderer)
Arquivos: criar `renderer/features/diagnostics/components/fluencySummary.ts` + spec e o componente que o mostra junto de "Tempos da sessão".
- [ ] Testes: agrupa por `backend`, largura da view e `hz`; olha todas as entradas guardadas (não só a sessão); p95 do grupo = mediana dos p95; soma as contagens; sem entradas não mostra nada.

### Tarefa 3: coletor na view (bento-theia-extension)
Arquivos: criar `fluency.ts` (janela de amostras e sonda com relógio e quadro injetáveis) + spec e `BentoFluencyContribution.ts`; registrar em `bento-frontend-module.ts`.
- [ ] Testes: p95 de 1..100 é 95; menos de 20 amostras não dá p95; `flush` vazio é `null`; `repeat`, modificadora, composição e view escondida ignorados; eco sem redesenho descartado; duas teclas antes do redesenho contam uma; chaves do relatório iguais às do contrato.

### Tarefa 4: regra e entrega
- [ ] R64 na constitution: métricas, contagens, tamanho, backend e o limite.
- [ ] `yarn check:all && yarn build && yarn build:ide`.
- [ ] `git add` por caminho (há docs de outra origem), commit `feat: measure how fast the IDE responds per screen`, push, CI verde, fast-forward da `main` (leva também `0e3447d`; conferir o CI).
- [ ] No app atualizado, conferir que a entrada `fluency` aparece no log.

## Achados recusados

- Medir o xterm num Chromium headless agora: a GPU por software não representa a Intel; as colunas e o WebGL do relatório dão o dado real.
- Opção de Wayland dentro do app: só se os números mostrarem ganho.
- Atraso até o monitor (câmera ou ferramenta externa): fora do alcance do app; anotado no rótulo.
- Event Timing no lugar do duplo quadro: exige amostrar por duração mínima e perde as teclas rápidas, que são a base do p95.

## Desvios na execução

- Revisão do código: tecla sem envio ao shell reinicia o eco; amostra com teto de 60 s; quadro que cruza a view escondida é descartado; a view confere a cada 1 min, só envia com 20 teclas ou mais, e o main tolera 5 s no intervalo.
- `webgl` fica: `guardTerminalRendering` zera o `webglAddon` na perda de contexto, então o 0 aparece.
- Com várias abas, o relatório das outras é descartado: aceito, a aba em uso é a que tem 20 teclas.
