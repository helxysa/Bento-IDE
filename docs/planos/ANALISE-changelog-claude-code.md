# Análise: changelog recente do Claude Code e o que serve ao Bento

Data: 21/12/2026. Claude Code instalado: **2.1.354** (tem tudo o que está abaixo; o changelog público vai até a 2.1.353, de 18/12). Lidas as versões 2.1.346 a 2.1.353 em https://code.claude.com/docs/en/changelog e as páginas de docs citadas. Nenhum código foi mudado.

Regra usada para julgar: ajuda o bento-browser, corta token fixo ou por tarefa, ou tira trabalho da IA e passa para script, sem quebrar R19 (só flags oficiais, nada muda em `~/.claude*`).

## Resumo em quatro frases

1. "Skills de servidores MCP" (agora GA) **não é o melhor caminho** para o Bento: exige protocolo MCP 2026-07-28 e a extensão Skills no `bento-ide`, não funciona no `claude -p` (o chat do Bento), e ignora `allowed-tools`, comandos `!` e `context: fork`. O mesmo ganho vem, mais simples, de um **plugin do Bento carregado com `--plugin-dir`** (flag oficial, por sessão), com skills e scripts.
2. Ferramentas "só para o app" (`_meta.ui.visibility: ["app"]`) **só servem a quem está dentro do Claude Code** (um mod ou, talvez, um hook `mcp_tool`). A interface do próprio Bento não precisa disso: ela já fala com o `bento-ide` direto, no main.
3. Os ganhos baratos e seguros estão em **metadados de ferramenta** que o Claude Code já entende (`readOnlyHint`, `idempotentHint`, `anthropic/alwaysLoad`) e em **regras por parâmetro no `--disallowedTools`** para cortar variantes caras do bento-browser.
4. Várias correções da 2.1.353 resolvem dores reais do Bento (o `browser_wait_for` rodando fora de ordem, o MCP HTTP que não reconectava depois de o Bento reiniciar), e merecem uma checagem de versão mínima.

## Itens que importam ao Bento

### Skills de servidores MCP agora GA (2.1.353)
- O que é: um servidor MCP pode servir skills (pasta com `SKILL.md` + arquivos) pela extensão `io.modelcontextprotocol/skills`: `skills/list`, `skills/get` e `resources/read` com manifesto de SHA-256 por arquivo. O Claude vê nome e descrição e lê o corpo só quando usa. Docs: https://code.claude.com/docs/en/mcp#use-skills-from-mcp-servers, https://code.claude.com/docs/en/skills#skills-from-mcp-servers, especificação em https://modelcontextprotocol.io/extensions/skills/overview
- Instalado tem: sim (desde 2.1.331; GA na 2.1.353).
- Para o Bento, a pergunta era: dá para o `bento-ide` servir skills de QA do navegador e encurtar o `--append-system-prompt`? Dá, mas com custos que não compensam:
  - O `McpProtocol.ts` fala no máximo `2025-06-18` e só tem `tools`; precisaria de `server/discover`, revisão 2026-07-28, `resources`, a extensão Skills e manifesto com digest.
  - Não roda em `claude -p` (o chat do Bento) nem com feature flags desligadas (`DISABLE_TELEMETRY`), e em Team/Enterprise fica desligado até 21/01/2027.
  - Numa skill MCP o Claude Code ignora `allowed-tools`, `!`, `context`, `${CLAUDE_SKILL_DIR}` e afins: os "scripts" viram texto lido como recurso, não arquivo para executar. Isso vai contra o script-first.
  - A própria doc recomenda: skill igual para todo usuário vai num plugin; skill MCP só quando o conteúdo depende da conta.
- O que fazer em vez disso: **plugin do Bento por `--plugin-dir`** (ver Recomendação 1). Skill MCP só faria sentido para conteúdo dinâmico por aba (ex.: "os fluxos salvos desta aba"), e isso já cabe numa ferramenta `list_flows`.
- Esforço alto, risco médio. **Não recomendado agora.**

### Ferramentas só para o app, `{ asApp: true }` no `$.mcp.call` dos mods (2.1.353)
- O que é: um servidor marca a ferramenta com `_meta.ui.visibility: ["app"]`; o Claude Code esconde a ferramenta do modelo (zero contexto), e só um mod consegue chamá-la com `$.mcp.call(..., { asApp: true })`. Docs: https://code.claude.com/docs/en/mcp (seção "Tool counts", que cita `_meta.ui.visibility`), https://code.claude.com/docs/en/mods, https://code.claude.com/docs/en/plugins/mods/api. A opção `asApp` por enquanto só aparece no changelog; a referência dos mods ainda não fala dela.
- Instalado tem: sim.
- Para o Bento: a tela do Bento **não ganha nada** com isso, porque roda no mesmo processo do servidor MCP. O ganho só aparece se o Bento puser código dentro do Claude Code:
  - Um **mod** do Bento (vem junto no plugin do `--plugin-dir`) com um gancho `tool.call` nas ferramentas do bento-browser. Ele substituiria o hook `curl` do R51 (sem shell e sem arquivo de token) e mandaria o passo para uma ferramenta app-only `record_browser_step`. Mais um `$.ui.status` com "navegador: N chamadas · X KB · fluxo ok" e um `/fluxo <nome>` que roda `run_saved_flow` sem turno do Claude e com `isTextDisplayOnly` (zero token).
  - Um hook de settings `type: "mcp_tool"` (https://code.claude.com/docs/en/hooks#mcp-tool-hook-fields) chamando a mesma ferramenta app-only. É mais simples que um mod, mas **não está documentado** se hook `mcp_tool` pode chamar ferramenta app-only, e a passagem de `tool_response` como entrada só aceita substituição em string. Precisa de teste antes.
- Riscos: mods param com `disableAllHooks`, `--safe-mode` ou `allowManagedModsOnly` da organização (manter o `curl` como reserva); mod não tem sandbox; o R48 e o R51 teriam de mudar.
- Esforço médio, risco médio. **Fase 3, como experimento**, não antes de `click_smart` e perfis.

### Auto mode mostra ao Claude as regras de bloqueio (2.1.353)
- O que é: no auto mode, o Claude lê `permissions.deny` (user, project, managed) e `autoMode.soft_deny`/`hard_deny` (user, managed) para não esbarrar nelas. Docs: https://code.claude.com/docs/en/auto-mode-config#claude-can-read-your-deny-rules
- Instalado tem: sim.
- Para o Bento: pouco útil. As regras do Bento vão por flag (`--disallowedTools`, `--settings`), e a doc não lista a origem "flag" entre as que o Claude lê. Escrever em `~/.claude` ou no `.claude/settings.json` do projeto quebraria o R19. Além disso, o `--disallowedTools` de ferramenta inteira já tira a ferramenta da lista, que é melhor que avisar.
- Ganho indireto: as regras por parâmetro (próximo item) recusam a chamada com mensagem clara, e o Claude aprende na primeira tentativa.

### Regras deny/ask num parâmetro de ferramenta MCP (2.1.352)
- O que é: `mcp__<server>__<tool>(param:valor)`, com `*`, só para parâmetro escalar de primeiro nível. Docs: https://code.claude.com/docs/en/permissions#match-by-input-parameter. A doc diz que, para MCP, a regra vai pelo `--disallowedTools` (o changelog diz que o arquivo de settings passou a aceitar; a flag funciona nos dois casos).
- Instalado tem: sim.
- Para o Bento: o launcher **já usa `--disallowedTools`**. Dá para cortar, sem IA e sem código novo, as variantes que mais gastam ou que fogem do plano (parâmetros conferidos no README do `@playwright/mcp` 0.0.86):
  - `mcp__bento-browser__browser_take_screenshot(fullPage:true)` e `(scale:device)`: o print maior e mais caro.
  - `mcp__bento-browser__browser_network_requests(static:true)`: lista imagens, fontes e scripts.
  - `mcp__bento-browser__browser_navigate(url:file:*)`: abrir arquivo local pelo navegador.
- Limite: parâmetro omitido nunca casa (não dá para exigir `filename` no snapshot) e não existe "negação" (não dá para dizer "só localhost"; isso continua no `open_local_app`).
- 100% script (flag). Esforço baixo, risco baixo; testar que valor booleano casa como `true`.

### Tool search e metadados de ferramenta (docs; parte mudou nas últimas versões)
- O que é: com tool search (ligado por padrão), o modelo vê só os nomes das ferramentas MCP e as instruções do servidor até buscar a definição. O servidor pode marcar `_meta["anthropic/alwaysLoad"]: true` numa ferramenta (2.1.285+), e o `--mcp-config` pode pôr `alwaysLoad` no servidor inteiro. `annotations.readOnlyHint` faz o Claude Code rodar a chamada em paralelo com outras de leitura; `idempotentHint` e `readOnlyHint` deixam repetir uma chamada que caiu com a conexão. Docs: https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search, https://code.claude.com/docs/en/mcp#mark-tools-that-are-safe-to-call-twice
- Para o Bento: o `tools/list` do `McpProtocol.ts` devolve só `name`, `description` e `inputSchema`, ou seja, nenhuma dica. E a orientação (`EFFICIENCY_PART`) manda carregar todas as ferramentas do servidor de uma vez, o que pode puxar dezenas de definições do Playwright que a tarefa nem usa.
- O que fazer: (a) `readOnlyHint` nas `get_*`, `list_environment_resources`, `check_edit`; `idempotentHint` em `open_file*`, `reveal_file`, `open_local_app`. (b) `anthropic/alwaysLoad` só nas 4 a 6 mais usadas segundo o `tool-usage.json` (provável: `get_workspace_context`, `apply_edit`, `open_local_app`, `run_saved_flow`, `save_flow`). (c) Trocar o "carregue tudo de uma vez" por "as principais já estão carregadas; busque as outras pelo nome". Medir com `/context` antes e depois.
- 100% script. Esforço baixo, risco baixo. Vira fitness: toda ferramenta do catálogo declara `annotations`.

### `earlier_results` no `claude -p --output-format json` (2.1.353)
- O que é: no JSON final, as respostas de turnos anteriores quando um trabalho em segundo plano abre outro turno.
- Para o Bento: o chat usa `--output-format stream-json`, que já recebe todos os eventos, então **não muda nada**. Útil só se um dia o Bento rodar `claude -p` em JSON simples para tarefas de script (ex.: gerar asserções sugeridas). As correções da 2.1.352 ("resultado do `-p` só com a última parte da resposta") ajudam o fallback do `ClaudeStreamParser`.

### Mudanças no prompt de permissão e no auto mode (2.1.353, 2.1.347)
- `ctrl+x d` (negar e seguir), `ctrl+x y` e `ctrl+x o` (permitir sempre ou uma vez depois de um bloqueio do auto mode), prompt do `rm -r` mostrando a pasta, prompt do sandbox em duas linhas.
- Para o Bento: servem a quem usa o CLI na aba, sem integração. Vale **conferir se o terminal do Theia deixa passar os atalhos `ctrl+x …`** (no Theia, `ctrl+x` é recortar). Isso pede abrir a janela, então fica para quando ela der o ok. Se não passar, o terminal do Claude precisa liberar esse acorde.

### Hooks (2.1.346 a 2.1.353)
- `PostToolUse` recebe sucesso vazio quando um comando é jogado para segundo plano (2.1.352, só em Bedrock/Vertex/Foundry ou com telemetria desligada) e pouca saída em comando com `sleep` que vai para segundo plano (2.1.349). **Afeta o espelho de comandos (R48)**: num desses cenários, o espelho mostraria um comando sem saída. O R48 já lê a saída do arquivo de tarefas, então o risco é pequeno; vale um caso de teste.
- Hook `mcp_tool` pode bloquear quando o servidor cai, e `onFailure: "continue"` desliga isso (2.1.353). Só importa se o Bento adotar `mcp_tool` (item app-only acima).
- `UserPromptSubmit` recebe `attachments` com caminho de cada imagem (2.1.348): sem uso claro hoje.
- `type: "http"` em hook existe e aceita cabeçalho com variável liberada em `allowedEnvVars` (https://code.claude.com/docs/en/hooks). Seria uma alternativa ao `curl`, sem depender do binário. Não é novidade destas versões e o token teria de ir para o ambiente do Claude, o que conflita com o cuidado atual do R48. Não recomendo.

### MCP: correções e novidades que afetam o Bento
- **Correção 2.1.353:** chamadas que o Claude punha depois do `browser_wait_for` do Playwright rodavam antes de a espera acabar (página velha). A orientação do Bento manda usar `browser_wait_for`; agora ficou confiável.
- **Correção 2.1.353:** o Claude Code não reconectava a servidor HTTP que respondia "Invalid session ID" depois de reiniciar. Isso é exatamente o "Limites conhecidos" do `docs/claude-terminal-mcp.md` (Bento reinicia e a sessão aberta perde o MCP). Testar no app instalado e, se resolveu, tirar o limite da doc.
- **Correção 2.1.353:** "transport dropped mid-call" quando só caía o canal de notificações HTTP. Ajuda o `apply_edit`, que espera até 25 s.
- **Correção 2.1.353:** chamada MCP podendo rodar duas vezes depois de credencial recusada.
- **MCP tasks** (chamadas longas que viram tarefa com `tasks/get`; 2.1.304+, ampliado na 2.1.347): seria o jeito nativo para `run_saved_flow` longo, `finish_recording` e a edição de vídeo da fase 4 com ffmpeg, e poderia aposentar o par `apply_edit`/`check_edit` com `pending`. Exige protocolo novo no `McpProtocol.ts`. Esforço médio. **Fase 3/4**, junto com o ffmpeg.
- **Assinatura de eventos MCP** (beta, 2.1.349, `CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1`): o Bento poderia avisar o Claude que o servidor local subiu ou que um fluxo salvo quebrou. Ainda é beta, pede auto mode, não funciona em `bypassPermissions`/`dontAsk` e exige protocolo 2026-07-28. Esperar.
- Resultado de ferramenta MCP em segundo plano acima de 50.000 caracteres vai para arquivo (2.1.346); `_meta["anthropic/maxResultSizeChars"]` sobe o limite por ferramenta. Bom para o futuro `inspect_request`: deixar no padrão, porque é exatamente o que economiza.
- `_meta["anthropic/requiresUserInteraction"]` força prompt em toda chamada, mesmo no auto mode. Candidato se um dia existir ferramenta que mexa em `.bento/segredos.env`.

### Riscos novos para o lançamento do Claude pelo Bento
- 2.1.347: organização com `disableSideloadFlags` em managed settings recusa `--mcp-config` (e `--plugin-dir`). Em conta Enterprise assim, o Bento perde os dois MCP. Vale detectar e avisar na tela, em vez de falhar calado.
- 2.1.353: subagentes começavam numa pasta vazia quando a pasta inicial era renomeada ou apagada (regressão corrigida). Isso tocava abas em worktree removida.

## Itens que não servem ao Bento (uma linha cada)

Só do terminal em tela cheia (Ghostty, kitty, foot); o terminal do Bento é xterm.js no Theia:
- Miniaturas de imagem no transcript (`CLAUDE_CODE_IMAGE_THUMBNAILS`): não aparece no xterm.js.
- Dica com o endereço do link ao passar o mouse: idem; o Bento já tem Ctrl+clique próprio.
- Mãozinha sobre botões e links: idem.
- Diálogos escurecendo o transcript e caracteres invisíveis como `U+`: cosmético, sem efeito no Bento.

De outros produtos ou provedores:
- Aviso de aposentadoria do Opus 4.1 (Bedrock/Vertex): o Bento usa OAuth e modelos atuais.
- `x-api-key` com `ANTHROPIC_AUTH_TOKEN`: o Bento remove chave de API (R17).
- Self-hosted runner (Claude Tag, `--hide-token-from-sandbox`): o Bento roda local.
- `/plugin install` no VS Code, `with-network-secrets` na web, CSV de custo do Code Review: outros produtos.
- Workflows que continuam após reinício (nuvem e Remote Control), auto-compact em Bedrock/Vertex/Foundry, notas do app desktop no `--resume`: não é o cenário do Bento.
- Melhorias da skill `/claude-api`: não toca o Bento.

Diagnóstico com ganho pequeno:
- Seção Claude in Chrome no `claude doctor`: só ajuda a explicar por que o Chrome está bloqueado; o Bento já passa `--no-chrome`.
- Avisos do `claude doctor` sobre caminhos do sandbox: o Bento não liga sandbox.
- Menos CPU com muitas regras de permissão: ganho automático e pequeno (o Bento tem poucas).
- Confirmação nova no login de MCP por link: o `bento-ide` usa Bearer por aba, sem OAuth.

## Recomendações em ordem

1. **Metadados nas ferramentas do `bento-ide`** (`readOnlyHint`/`idempotentHint`, `anthropic/alwaysLoad` nas 4 a 6 mais usadas pelo `tool-usage.json`) e `EFFICIENCY_PART` reescrita para não carregar tudo. 100% script; o modelo só se beneficia (paralelo, repetição segura, uma busca a menos). Esforço baixo. Fitness: toda ferramenta declara `annotations`. Medir com `/context`.
2. **Regras por parâmetro no `--disallowedTools` do bento-browser** (`fullPage:true`, `scale:device`, `static:true`, `url:file:*`). 100% script, zero código de domínio além da lista no `competingBrowserArgs`. Esforço baixo. Teste unitário da lista e teste de integração que a recusa acontece.
3. **Plugin do Bento por `--plugin-dir`** (no lugar das skills MCP): skills `qa-navegador`, `gravar-fluxo` e `quadro` com o texto de hoje do `TEST_PLAN_PART`, `RECORDING_PART` e `FLOW_PART`, mais o que a fase 2 trouxer (`click_smart`, perfis, `params`). Os scripts da pasta da skill, chamados por `${CLAUDE_SKILL_DIR}` e liberados em `allowed-tools`, seriam: repetir fluxo headless, exportar `.spec.ts`, validar vídeo com ffprobe. Ganho de token fixo honesto: ~1.660 caracteres (~450 tokens) saem do prompt e entram ~3 descrições (~130 tokens); como o prompt fica em cache, a economia em dinheiro é pequena. O ganho real é poder crescer a orientação da fase 2 sem crescer o custo fixo, e funciona também no chat (`claude -p`), onde skill MCP não funciona. O texto da skill é para o modelo; os scripts são 100% script. Esforço médio. Riscos: `disableSideloadFlags` da organização, e a skill precisa de boa descrição para ser chamada (medir no `tool-usage.json`). Pede uma regra nova na constitution (plugin do Bento só por `--plugin-dir`, gerado no build, nada instalado em `~/.claude`).
4. **Versão mínima do Claude Code 2.1.353** com aviso na tela Ferramentas, por causa das correções do `browser_wait_for` e da reconexão HTTP. Depois, testar no app instalado a volta do MCP após reiniciar o Bento e atualizar "Limites conhecidos". 100% script. Esforço baixo.
5. **Experimento da fase 3: app-only + mod** (ou hook `mcp_tool`) para o registro dos passos do navegador, a linha de status de economia e o `/fluxo <nome>` sem turno do Claude. Só depois de confirmar, num teste sem janela, que ferramenta app-only fica fora do contexto e que hook `mcp_tool` ou mod consegue chamá-la. Manter o `curl` como reserva. Junto disso, avaliar **MCP tasks** para fluxo longo e para a edição de vídeo com ffmpeg da fase 4.

Fica fora por ora: skills servidas pelo `bento-ide`, assinatura de eventos MCP (beta), `earlier_results` e regras de auto mode em `~/.claude`.
