# Plano: navegador do Bento independente por aba

## 1. Pedido
Com várias abas e workspaces abertos, o `bento-browser` de uma aba às vezes cai ("Connection closed" / "MCP server bento-browser is not connected") ou fala com o navegador de outra aba. Cada aba precisa do seu navegador, sempre.
Fora: interação manual na aba Navegador, MCP compartilhado entre abas.

## 2. Pesquisa e evidência (máquina real, 2026-12-14)
- O Claude da aba sobrevive ao reinício do Bento (de propósito). O `--mcp-config` dele grava `command: /tmp/.mount_Bento-XXXX/bento-ide` e o `cli.js` dentro dessa montagem (`IdeMcpRuntime.ts:23`, `nodeRuntime.ts:26`).
- O Bento foi reiniciado às 10:43 (montagem nova `DQDzWg`). Dois MCPs ainda rodam da montagem antiga `cMtoB5`, que já não existe. O Claude da `boss2-0` aba 4 (aberto às 10:31) ficou sem MCP: qualquer religação chama um caminho que sumiu.
- Experimento: com o MCP rodando, apagar a pasta dele não o derruba, e o navegador caindo e voltando também não. O ponto frágil é subir de novo, que depende do caminho antigo.
- Portas: `BrowserTabEntries.ts:72` escolhe a porta gravada, senão `39300+portOffset`, pulando só as abas já carregadas. Em `~/.config/bento/mcp` há duas abas com 39300 e duas com 39360. A porta que o Claude vivo usa (`/proc`) só vira apelido, e se outra aba já pegou essa porta o apelido é descartado (`BrowserPreviewRegistry.ts:68`): o Claude fica falando com o navegador da outra aba.

## 3. Causa-raiz
1. Comando do MCP preso à montagem temporária do AppImage que abriu o Claude.
2. A porta da aba não respeita a que o Claude vivo usa de fato. Outra aba pode tomá-la.

## 4. Regras
- C1 R4/R6: entre features só pelo `index.ts`; helper comum em `main/shared`.
- C2 R11/R12: teste unitário das regras novas; integração sem janela com porta exclusiva.
- C3 R19: Claude só com flags oficiais; nada em `~/.claude*`.
- C4 R27/R8: limites de tamanho.

## 5. Estratégia
- A: no AppImage, o comando do MCP é o arquivo fixo `$APPIMAGE` (`~/Applications/Bento-IDE.AppImage`) com `ELECTRON_RUN_AS_NODE=1` e um lançador estável `~/.config/bento/mcp/bento-browser-mcp.cjs`, que acha o `cli.js` pelo `APPDIR` da montagem nova. Testado à mão: o AppImage monta a si mesmo e o `APPDIR` vem certo, mesmo herdando um antigo.
- B: a porta da aba passa a ser: a que o Claude vivo dela chama > a gravada > `39300+offset`, pulando as portas das outras abas carregadas e as que os Claudes vivos das outras abas chamam.
- Descartada: copiar o Electron para fora do AppImage (cerca de 180 MB a cada versão).
- Limite: máquina sem user namespaces faz o AppRun pôr `--no-sandbox` antes do script e o lançador não sobe. Não é o caso desta máquina (`unshare -Ur true` ok).

## 6. Tarefas
- T1 `browserMcpLaunch.ts` (+ spec): comando estável e código do lançador; `IdeMcpRuntime` grava o lançador e usa.
- T2 `liveMcpPorts`: reconhecer o lançador; registro recebe as portas vivas das outras abas.
- T3 `chooseTabDebugPort` no core-domain (+ spec) e `BrowserTabEntries` usando.
- T4 docs: `docs/navegador-integrado.md`.

Rastreio: cai/não conecta → T1, T2; aba errada → T2, T3.
