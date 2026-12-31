# Plano: o painel mostra o consumo do projeto, por parte

> Executar com superpowers:executing-plans.

**Card (pedido):** "as informações estão divergentes: o painel diz que não tem nada em uso, mas as abas dizem que tem. Contabilizar outras ferramentas aí dentro, especificar o consumo (pode ser banco, várias coisas). O espaço livre também não faz sentido."

## Causas confirmadas

1. "em uso" é só a soma dos servidores listados (`ServersList.tsx:47`, `usedBytes(items)`); a dica da aba soma Claude, MCPs, terminais, soltos e editor.
2. "livres" é a RAM disponível do computador inteiro (`buildRunningLeftovers.ts`, `os.freemem()`), sem dizer que é RAM nem de quanto.
3. Um `yarn check:all` virou "servidor" (`~/.config/bento/servers/recipes.json`: "node (vitest 1)", portas 42431 e 45745, temporárias). Fica desligado, com 0 B e um botão que rodaria o teste de novo.

## Desenho

Painel "Consumo · <projeto>":
- total: `X de RAM neste projeto`;
- partes (zeradas não aparecem): Claude · MCPs e comandos · Editor · Navegador · Terminais · Outros soltos · cada container ligado do projeto (nome; "banco" para postgres, mysql, mariadb, mongo; "cache" para redis) · Servidores;
- rodapé da memória: `Livre no computador: Y de Z de RAM`;
- abaixo, a lista de servidores como hoje.

Cada processo conta uma vez: a árvore dos servidores listados é excluída das partes e aparece só em "Servidores".

## Critérios de aceite

- CA1: com Claude rodando e nenhum servidor, o total é maior que 0 e mostra as partes.
- CA2: total = soma das linhas; um servidor iniciado pelo Claude não conta duas vezes.
- CA3: container ligado do projeto aparece com nome e memória; Docker fora do ar não derruba o painel.
- CA4: a linha de memória livre diz que é RAM do computador e o total dela.
- CA5: processo só com portas temporárias (>= 32768) não vira receita, e a receita antiga assim é apagada.
- CA6: falha na leitura do consumo mantém a lista de servidores.
- CA7: painel fechado não lê consumo nem roda `docker stats`.

## Etapas

1. **Receita só com porta fixa** (`core-domain/.../resources`): em `ListServersUseCase.recipeFor`, portas todas >= 32768 → motivo "porta temporária"; `isStale` apaga receita assim. Testes em `ServerPanelUseCases.spec.ts`. CA5.
2. **Separar Claude de MCPs e excluir pids** (`ResourcePorts.ts`, `ProcTabMemoryAdapter.ts`): `memoryOfTabs(tabs, excludedPids?)`; `TabMemoryParts` ganha `claudeTools` opcional (parte de `claude` que não é o processo `claude`; `claude` continua sendo o total, a dica da aba não muda). Testes no spec do adapter. CA2.
3. **Use case `ReadProjectConsumptionUseCase`** (`resources/application`): portas `memory` (TabMemoryGateway), `views` (`memoryOfViews`), `containers(tabId)` (GetProjectResourcesUseCase com `measureDisk:false, stats:true`); devolve `{ parts: {kind,label,bytes}[], totalBytes }`; containers com falha → sem linha. Abas: as do projeto. Testes. CA1, CA3.
4. **Ligar no painel**: `ServersDto` ganha `consumption: ConsumptionDto | null` e `totalRamBytes`; só com `request.open`; erro → null. Fiação em `buildRunningLeftovers.ts`/bootstrap. CA6, CA7.
5. **UI** (`resources-panel`): `ServersList` mostra total, partes e o rodapé; título "Consumo · projeto"; estado vazio continua. Testes em `ServersPanel.spec.tsx`. CA1, CA4.
6. `yarn check:all`, build, commit, push, CI, avançar `main`.

Pontos de checagem: após a etapa 2 e após a 5.

## Fora do escopo

- PSS no lugar de RSS (a soma RSS conta memória compartilhada duas vezes; é a mesma medida da dica da aba hoje).
- Processos do Bento que são de todos os projetos (Electron, backend do Theia).
- Ligar/desligar containers por este painel (já existe em Recursos).

## Revisões (PO, Scrum, requisitos) — valem sobre o texto acima

Aceito:
- Consumo em IPC e hook próprios, uma leitura por vez; a lista de servidores não espera o `docker stats`.
- Containers direto do `DockerGateway.snapshot({stats:true})` + inventário pela pasta do projeto + `classifyContainer` (sem precisar de aba); só ligados; sem stats mostra "—"; Docker fora do ar vira aviso.
- Falha de leitura nunca vira 0: `ps` vazio falha no modo estrito e o scan com `ok:false` falha; a tela diz "Não deu para ler o consumo"; antes da primeira leitura, "Lendo o consumo…".
- Total só do projeto: processos de aba fechada ou sem dono entram só se a pasta é do projeto.
- Processo só com portas temporárias fica na lista (dá para desligar), sem receita, e a memória dele continua na parte de origem.
- Porta temporária: todas >= 32768 E nenhuma no `PORT` nem no comando (porta alta configurada continua).
- Pids de servidor entram como RSS zero na tabela (os filhos continuam contados).
- R42 e a regra nova na constitution; nomes "Servidores" viram "Consumo" no painel e na faixa.
- Rodapé diz que o Bento em si (comum a todos os projetos) não entra.

Recusado / presumido:
- "Espaço livre" é RAM (o número da tela é RAM); disco continua em Recursos.
- Banco instalado fora do Docker não entra.

Ordem (saiu num commit só: a retirada de `freeBytes` mexe nos mesmos arquivos): (1) receita temporária; (2) memória por parte; (3) use case e containers; (4) IPC e UI.

Ficou de fora na limpeza: um scan de processos só para a lista e o consumo; `useServersList` usar `startPolling`; uma classificação única de "servidor" para a lista e o consumo (um teste rodando aparece na lista, sem religar, e a memória dele conta em "MCPs e comandos").
