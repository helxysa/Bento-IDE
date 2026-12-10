# Pesquisa técnica: arquitetura do chat do Bento com o Claude Code

- **Data da consulta:** 2026-12-09
- **Versões verificadas:**
  - Claude Code CLI instalado localmente: `2.1.340` (verificado com `claude --version` e `claude --help`).
  - `@anthropic-ai/claude-agent-sdk`: `0.3.337` (npm, publicado em 2026-12-08). O pacote foi baixado e o `sdk.mjs`/`sdk.d.ts` foram inspecionados.
  - Projeto Bento (`packages/desktop-shell`): Electron `^35.2.1`, React `^18.3.1`, electron-vite `^3.1.0`, `StrictMode` ativo em `src/renderer/main.tsx`.
  - Outras bibliotecas citadas (npm, 2026-12-09): `ai` 7.1.3, `@agentclientprotocol/sdk` 2.13.2, `@agentclientprotocol/claude-agent-acp` 0.115.1, `xstate` 5.33.5, `p-queue` 10.0.0, `async-mutex` 0.5.0, `tree-kill` 1.2.2, `execa` 10.2.1 (exige Node >= 22).
- **Escopo:** pesquisa e proposta, sem nenhuma alteração no código. Nenhum prompt real foi executado no Claude. As validações empíricas se limitaram a `claude --help`/`--version` e à inspeção estática do pacote do SDK.

## Legenda de classificação

Cada afirmação importante leva uma das marcas:

- **(A)** prática comprovada em projeto real (código-fonte lido);
- **(B)** documentada oficialmente;
- **(C)** decisão sugerida por análise;
- **(D)** hipótese a validar (com o que falta para validar).

Os caminhos de código do Bento são relativos a `packages/desktop-shell/src/`.

---

## 0. Resumo executivo

**Veredito.** A arquitetura atual tem uma boa separação em camadas no processo main: contratos com zod, uma *strategy* por tipo de conta, um parser isolado e um logger de diagnóstico. O que a limita são **decisões estruturais de execução**, não a organização das pastas:

1. A execução é um `ipcRenderer.invoke` de longa duração. O ciclo de vida do processo `claude` fica preso a uma Promise de request/response e a um hook React. Não existe uma entidade "execução" (Run) no main que possa ser consultada, cancelada ou reanexada.
2. Cada mensagem abre um processo `claude -p` novo, sem `--session-id` nem `--resume`. O histórico vai como texto (últimas 6 mensagens) dentro do argumento `-p`. Com isso se perdem os resultados de ferramentas, há reprocessamento e existe o risco de estourar o limite de tamanho de argumento do Linux (ver 3.6).
3. O estado da conversa é do renderer, e a regra "uma execução por conversa" só existe no `sendCurrentDraft`.

**Não é necessária uma reescrita.** O caminho mais seguro é incremental:

1. criar um **registro de execuções (Run Registry)** no main, com cancelamento real e limpeza no encerramento do app;
2. aplicar **uma execução ativa por conversa** de forma autoritativa no main e unificar `dispatchPrompt` e `sendCurrentDraft`;
3. ler as **métricas reais** já emitidas pelo `stream-json` (`session_id`, `usage`, `modelUsage`, `total_cost_usd`, `duration_ms`, `num_turns`, `ttft_ms`);
4. adotar **sessões do Claude Code** (`--session-id` na primeira mensagem e `--resume` nas seguintes), com o prompt enviado por **stdin**;
5. fazer **streaming de texto incremental** com eventos numerados (`seq`);
6. só depois decidir entre **processo persistente por conversa** (`--input-format stream-json`, de preferência via Agent SDK) e manter um processo por mensagem.

O Agent SDK é um candidato sério para a etapa 6, mas há uma ressalva de termos de uso sobre login claude.ai em produtos de terceiros (ver 9.1).

---

## 1. Referências consolidadas

### 1.1 Claude Code CLI (headless / print), a fonte primária

Flags confirmadas no `claude --help` da versão 2.1.340 (B, verificado localmente):

- `-p/--print`;
- `--output-format text|json|stream-json`;
- `--input-format text|stream-json` ("realtime streaming input");
- `--include-partial-messages`;
- `--include-hook-events`;
- `--replay-user-messages`;
- `--forward-subagent-text`;
- `-r/--resume [id|nome]`, `-c/--continue`, `--session-id <uuid>`, `--fork-session`, `--no-session-persistence`;
- `--max-budget-usd`;
- `--strict-mcp-config`, `--mcp-config`;
- `--setting-sources <user,project,local>`;
- `--bare`, `--safe-mode`, `--restricted`;
- `--exclude-dynamic-system-prompt-sections`;
- `--system-prompt-snapshot on|off`;
- `--append-system-prompt`;
- `--autocompact <auto|tokens>`;
- `--permission-mode` (`acceptEdits`, `auto`, `bypassPermissions`, `manual`, `dontAsk`, `plan`);
- `--permission-prompts host|none`;
- `--fallback-model`;
- `--effort`;
- `--tools`, `--allowedTools`, `--disallowedTools`.

Pontos documentados relevantes para o Bento ([headless](https://code.claude.com/docs/en/headless)):

- **Texto incremental:** `stream_event` com `event.delta.type == "text_delta"` quando se usa `--output-format stream-json --verbose --include-partial-messages` (B).
- **Fim de turno:** o fim é a mensagem `type: "result"`. Uma notificação de tarefa pode vir depois de um `result` e iniciar outro turno, então os eventos devem ser filtrados por `type` (B).
- **Subagentes:** as mensagens de subagentes trazem `parent_tool_use_id`. Por padrão vêm só os `tool_use`/`tool_result` deles; com `--forward-subagent-text` vêm também os textos (B).
- **Retentativas:** o evento `system/api_retry` traz `attempt`, `max_retries`, `retry_delay_ms`, `error_status` e `error`, este último com categorias como `rate_limit`, `overloaded` e `authentication_failed` (B). O parser atual ignora esse evento. Ele é útil para explicar a demora do status "Aguardando o modelo".
- **`system/init`:** traz `session_id`, `model`, `tools`, `mcp_servers` (com `status`), `skills`, `plugins`, `plugin_errors` e `capabilities` (por exemplo `interrupt_receipt_v1`). Os tipos estão em [TypeScript SDK reference](https://code.claude.com/docs/en/agent-sdk/typescript) (B).
- **Sinais ("Stop a run with SIGTERM"):**
  - **SIGTERM:** o CLI sai com código 143, "leaves the turn that was in progress unfinished and records no result for it", encerra a árvore de processos dos comandos Bash em execução, roda os hooks `SessionEnd` e, durante a saída, "starts no new tool call, sends no new model request". Para **terminar o turno de forma limpa**: "send SIGINT, or call the Agent SDK's `interrupt()`, before you stop the process" (B).
- **Trabalho em segundo plano:** depois do turno, um `claude -p` pode **continuar vivo esperando trabalho em segundo plano** (subagentes, comandos ou Monitor em background), por até 10 minutos de espera ociosa por padrão (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`) (B). Isso afeta o timeout de inatividade de 180 s do Bento e a percepção de que "o processo continua".
- **`--bare`:** "recommended mode for scripted and SDK calls… will become the default for `-p` in a future release". Porém, no help local: "Anthropic auth is strictly ANTHROPIC_API_KEY or apiKeyHelper… (OAuth and keychain are never read)" (B). **Consequência para o Bento: `--bare` não serve para as contas OAuth.** E, se virar padrão do `-p` no futuro, o Bento precisará desligá-lo explicitamente (D: acompanhar o changelog).
- **Aviso de segurança:** sem `--bare`, o `claude -p` "runs the hooks in a project's `.claude/settings.json` and connects the MCP servers in its `.mcp.json`, even in a folder you've never trusted" (B).

Sessões ([sessions](https://code.claude.com/docs/en/sessions)):

- As transcrições ficam em `~/.claude/projects/<project>/<session-id>.jsonl`, ou dentro de `CLAUDE_CONFIG_DIR` quando definido (B). **No Bento, cada conta tem o próprio `CLAUDE_CONFIG_DIR`, então a sessão fica presa à conta.**
- `--resume <id>` procura a sessão em todos os projetos da máquina, sob o mesmo config dir (B).
- Sessões de `-p`/SDK não aparecem no picker, mas são retomáveis por ID (B).
- A retenção padrão é de 30 dias (`cleanupPeriodDays`) (B).
- **"If you resume the same session in two terminals or two `claude -p` runs at the same time, both write to one transcript… messages from one of them can be missing"** (B). Esse é um argumento forte para uma trava por conversa.
- Com `-p --resume`, o modo de permissão é o de um `-p` novo. Por isso o Bento continua precisando passar `--permission-mode` (B).
- Flags que **não** são restauradas no resume e devem ser repassadas: `--mcp-config`, `--add-dir`, `--settings`, `--fallback-model`, `--tools`/`--allowedTools` (B).
- `CLAUDE_CODE_PROJECT_DIR_NAME` só vale junto com `CLAUDE_CONFIG_DIR` (B).
- O formato do JSONL "is internal… changes between versions" (B). Não se deve parsear o arquivo diretamente.

Prompt caching ([prompt-caching](https://code.claude.com/docs/en/prompt-caching)):

- O cache é por prefixo exato. A ordem é sistema+ferramentas, depois contexto do projeto (CLAUDE.md, memória) e por fim a conversa (B).
- **TTL:** numa assinatura Claude, dentro da cota do plano, a conversa principal (o que inclui execuções `-p`) recebe **1 h**. Subagentes recebem 5 min. Com API key o padrão é 5 min (B). Há controle por `CLAUDE_CODE_PROMPT_CACHE_TTL`/`promptCacheTtl` (B).
- **Escopo do cache:** "effectively scoped to one machine and directory". Sessões sequenciais compartilham prefixo "only when the git status snapshot taken at startup matches" (B). **Para o Bento, um `claude -p` novo depois de o Claude ter editado arquivos tende a ter outro snapshot de git, e o prefixo da conversa perde o cache.** Já uma sessão retomada mantém o prompt de sistema registrado (`--system-prompt-snapshot`, ligado por padrão) e o histórico idêntico, então o prefixo é preservado (B + C).
- Trocar de **modelo** invalida o cache, porque cada modelo tem o próprio. Trocar effort não invalida nos modelos 5.5 com assinatura/API key (B).
- `--exclude-dynamic-system-prompt-sections` move cwd, ambiente e git status para a primeira mensagem do usuário, o que "improves cross-user prompt-cache reuse" (B, help local).

Custos e contexto ([costs](https://code.claude.com/docs/en/costs), [context-window](https://code.claude.com/docs/en/context-window), [cost-tracking](https://code.claude.com/docs/en/agent-sdk/cost-tracking)):

- As definições de ferramentas MCP são **adiadas por padrão** (tool search): só nomes e instruções entram no contexto (B).
- Skills entram apenas como descrições até serem invocadas (B).
- No `result`:
  - `usage` cobre "main agent loop only" e exclui subagentes (B);
  - `modelUsage` inclui subagentes e compactação, por modelo, com `contextWindow` e `maxOutputTokens` (B, conferido em `sdk.d.ts` 0.3.337);
  - `total_cost_usd` é uma estimativa local, não faturamento (B).
- O `output_tokens` por mensagem `assistant` é **placeholder**. O valor real vem do `result` (B).
- Mensagens `assistant` com o mesmo `message.id` (ferramentas paralelas) devem ser deduplicadas (B).
- Ao **retomar** uma sessão, o `total_cost_usd` do `result` já inclui o gasto anterior a partir da v2.1.277. Por isso não se deve somar os valores entre execuções retomadas (B).

Telemetria ([monitoring-usage](https://code.claude.com/docs/en/monitoring-usage)):

- O CLI exporta métricas e eventos OTel com `CLAUDE_CODE_ENABLE_TELEMETRY=1` (B).
- Os eventos incluem `claude_code.api_request` (`cost_usd`, `duration_ms`, tokens, `request_id`) e `claude_code.tool_result` (`tool_name`, `duration_ms`). `prompt.id` liga todos os eventos de um prompt e `OTEL_RESOURCE_ATTRIBUTES` permite atributos próprios (B).
- Traces existem em beta (B).

### 1.2 Claude Agent SDK (TypeScript)

Fontes: [overview](https://code.claude.com/docs/en/agent-sdk/overview), [typescript](https://code.claude.com/docs/en/agent-sdk/typescript), [streaming input](https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode), [cost-tracking](https://code.claude.com/docs/en/agent-sdk/cost-tracking).

**Mecanismo.** O SDK é "a library that runs the Claude Code binary" (B). Na inspeção do pacote 0.3.337:

- ele spawna o CLI com `--output-format stream-json --verbose --input-format stream-json` (A, `sdk.mjs`);
- conversa por stdin com envelopes `{"type":"control_request","request_id":…,"request":{"subtype":"interrupt"}}` (A, `sdk.mjs`);
- no `close()`, fecha o stdin, espera 2000 ms, manda `SIGTERM` e, se o processo não sair em 5 s, `SIGKILL` (A, `sdk.mjs`: `ztt=2000`, `setTimeout(…SIGKILL…,5000)`);
- mantém um registro de filhos com `killAll()` em `process.on("exit")` (A).

**API útil para o Bento:**

- `query({prompt: string | AsyncIterable<SDKUserMessage>, options})` (B);
- opções `abortController`, `resume`, `sessionId`, `forkSession`, `includePartialMessages`, `settingSources`, `strictMcpConfig`, `mcpServers`, `pathToClaudeCodeExecutable`, `env`, `cwd`, `model`, `permissionMode`, `maxBudgetUsd`, `persistSession`, `canUseTool`, `hooks` (B);
- métodos do objeto `Query`, apenas no modo streaming input: `interrupt()`, `setModel()`, `setPermissionMode()`, `getContextUsage()` e `close()` (B);
- funções de sessão: `listSessions`, `getSessionMessages`, `getSessionInfo`, `forkSession`, `renameSession` (B);
- `SDKAssistantMessage.aborted` marca uma mensagem truncada por interrupção; `context_usage` traz `SDKContextUsage` com `total_tokens` e `raw_max_tokens` (B).

**Pontos de atenção:**

- O pacote é **ESM puro** (`"type": "module"`, `sdk.mjs`) (A). No main do Electron 35 com electron-vite isso precisa de bundling ESM ou de `import()` dinâmico (D: validar no build).
- Os binários de plataforma vêm como `optionalDependencies`. O `linux-x64` tem cerca de **428 MB** descompactado (A, `npm view`). Com `pathToClaudeCodeExecutable` apontando para o `claude` instalado e instalação com `--omit=optional`, dá para evitar o peso (C).
- **Termos de uso:** "Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK" (B). Ver 9.1.

### 1.3 Zed + ACP (Agent Client Protocol) e o adaptador `claude-agent-acp`

- **Protocolo** ([prompt turn](https://agentclientprotocol.com/protocol/prompt-turn)):
  - `session/prompt`, notificações `session/update` (`agent_message_chunk`, `tool_call`, `tool_call_update`, `plan`, `usage_update`) e `session/cancel` (B);
  - semântica de cancelamento: o cliente marca as ferramentas pendentes como `cancelled`, e o agente **deve** responder ao `session/prompt` com `stopReason: "cancelled"`, convertendo exceções de abort em `cancelled` em vez de erro (B);
  - o cliente aceita updates que chegam depois do cancel (B).
- **Implementação:** [agentclientprotocol/claude-agent-acp](https://github.com/agentclientprotocol/claude-agent-acp) (cerca de 2,8k estrelas, ativo em 2026-12-08):
  - usa o **Agent SDK** com `settingSources: ["user","project","local"]`, `includePartialMessages: true`, `pathToClaudeCodeExecutable` e `resume` (A, `src/v1/acp-agent.ts`, linhas próximas de 11162, 11198, 11226 e 11361);
  - tem um "force cancel" de 30 s caso o SDK trave depois de `interrupt()` (`DEFAULT_FORCE_CANCEL_GRACE_MS = 30_000`, citando uma issue de `TaskOutput` bloqueado) e um teardown de sessão de 5 s (A, `src/v1/acp-agent.ts` linhas 549-562).
  - O arquivo tem cerca de 12,5 mil linhas. **Lição: processo persistente + interrupção + fila + steering é onde mora a complexidade real.**
- **O que o Bento aproveita:**
  - o modelo de eventos (chunk de texto / tool_call / tool_call_update / usage) e a semântica de cancel (C);
  - opcionalmente, rodar o `claude-agent-acp` como subprocesso e falar ACP, o que daria multi-agente (Gemini CLI e Codex também falam ACP). Mas é uma mudança de paradigma (C/D).

### 1.4 Wrappers de GUI do Claude Code

- **opcode** (ex-claudia, [winfunc/opcode](https://github.com/winfunc/opcode), Tauri/Rust, cerca de 22k estrelas):
  - spawna `claude -p … --output-format stream-json` por mensagem e usa `-c` para continuar ou `--resume <session_id>` para retomar (A, `src-tauri/src/commands/claude.rs`: `continue_claude_code`, `resume_claude_code`);
  - tem um **ProcessRegistry** com `run_id` → processo, `kill_process` e fallback por PID com `kill`, esperando até 5 s (A, `src-tauri/src/process/registry.rs`);
  - `cancel_claude_execution` busca o processo pela sessão no registro (A).
  - **Prova que "processo por mensagem + `--resume` + registro de processos" funciona em produto real.** Desvantagens: usa `--dangerously-skip-permissions` e mata direto (SIGKILL via `start_kill`), sem interrupção limpa.
- **claudecodeui** ([siteboon/claudecodeui](https://github.com/siteboon/claudecodeui), cerca de 15k estrelas):
  - **migrou para o Agent SDK** (`import { query } from '@anthropic-ai/claude-agent-sdk'`), com conjunto de sessões abortadas, `resume` com o ID nativo do provedor e `settingSources = ['project','user','local']` (A, `server/modules/providers/list/claude/claude-runtime.provider.ts`).
  - Também lida com o caso de "nova execução assume o session id e a anterior é interrompida" (A, comentário nas linhas 130-136).

### 1.5 Cline e Roo Code

- **Cline** ([cline/cline](https://github.com/cline/cline)) foi reorganizado num SDK (`sdk/packages/core`):
  - tem fila de prompts por sessão com entrega `"queue" | "steer"` (A, `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts`);
  - tem persistência de sessão em arquivos com escrita atômica (A, `sdk/packages/core/src/session/stores/atomic-file.ts`, `conversation-store.ts`).
  - Cline fala direto com a API e não embrulha o Claude Code. A relevância está no **controle de turnos por sessão** e na **persistência**.
- **Roo Code** ([RooCodeInc/Roo-Code](https://github.com/RooCodeInc/Roo-Code)) está **arquivado** desde 2026-05 (A, API do GitHub). Serve de referência histórica, não deve ser dependência.

### 1.6 OpenCode, Codex CLI, Gemini CLI, Goose, Continue, Aider, OpenHands

- **OpenCode** ([anomalyco/opencode](https://github.com/anomalyco/opencode), antes `sst/opencode`):
  - arquitetura cliente/servidor, em que o TUI e as IDEs são clientes de um servidor HTTP local ([server docs](https://opencode.ai/docs/server/)) (B);
  - `POST /api/session/{id}/prompt` **enfileira** e retorna sem esperar o agente; `POST /api/session/{id}/interrupt`; `GET /api/experimental/session/{id}/log?follow=true` faz replay dos eventos armazenados e depois segue ao vivo (B).
  - **Lição direta para o Bento:** desacoplar "enviar" de "acompanhar". O envio retorna um `runId` e o acompanhamento é um stream com replay.
- **Codex CLI app-server** ([docs](https://developers.openai.com/codex/app-server)):
  - JSON-RPC sobre stdio com thread → turn → item; `turn/start`, `turn/interrupt` (o turno termina com status `interrupted` e depois vem `turn/completed`) (B);
  - cada item segue `item/started` → deltas (`item/agentMessage/delta`) → `item/completed`, e o texto é remontado por `itemId` (B, via docs e PR citados na busca).
  - **Lição:** um ciclo de vida explícito por item e por turno.
- **Gemini CLI** ([google-gemini/gemini-cli](https://github.com/google-gemini/gemini-cli)) e **Goose** ([aaif-goose/goose](https://github.com/aaif-goose/goose)) falam ACP (D: não verifiquei o código nesta pesquisa; a afirmação vem da documentação do ACP e da ampla adoção relatada).
- **Continue**, **Aider** e **OpenHands** falam direto com APIs de LLM (Aider em Python/terminal, OpenHands em servidor com sandbox). Como não embrulham o Claude Code, seus padrões de processo têm pouca transferência. Não foram lidos a fundo e ficam como referência secundária (D).

### 1.7 VS Code

- No VS Code, as extensões rodam num **Extension Host** separado da UI, e chat/agent mode passam por serviços no host. A separação UI ↔ processo de execução, com cancelamento por `CancellationToken`, é o padrão (B, conhecimento da documentação pública de arquitetura do VS Code; não li o código-fonte nesta sessão, então trate os detalhes como D).
- **Lição:** a execução nunca vive na UI. A UI segura apenas um handle e um token de cancelamento (C).

### 1.8 Vercel AI SDK (modelo de streaming para UI)

- O UI Message Stream ([stream-protocol](https://ai-sdk.dev/docs/ai-sdk-ui/stream-protocol)) tem as partes `start`, `text-start`/`text-delta`/`text-end` (com `id`), `reasoning-*`, `tool-input-start`/`tool-input-delta`/`tool-input-available`, `tool-output-available`, `start-step`/`finish-step`, `finish` (com `finishReason`, incluindo `interrupted`), `abort` e `error`, transportadas via SSE (B).
- O `useChat` expõe `status: 'submitted'|'streaming'|'ready'|'error'`, `stop()`, `resumeStream()` e a opção `throttle` em ms para as atualizações reativas (B, [useChat](https://ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat)). **Não existe `experimental_throttle` na versão atual; o nome é `throttle`** (B).
- **Lição:** um modelo de "partes" com id (texto, raciocínio, ferramenta) e estados explícitos. O `useChat` em si não se encaixa bem num transporte IPC (C).

### 1.9 Electron

- **MessagePorts** ([message-ports](https://www.electronjs.org/docs/latest/tutorial/message-ports)): `MessageChannelMain`, envio por `webContents.postMessage(canal, msg, [port])`, caso de uso "reply streams" e evento `close` quando a outra ponta fecha (B).
- O padrão já usado no Bento para processos externos é o grupo de processos (`detached: true` + `process.kill(-pid, 'SIGKILL')`) (A, `main/features/task-tabs/infrastructure/TheiaBackendProcessManager.ts` linhas 85-96 e 110-125).

### 1.10 O que fica com o Bento e o que pode ser delegado

Deve ficar com o Bento (C):

- identidade da conversa e da aba, e o vínculo conversa ↔ conta ↔ cwd ↔ `session_id`;
- trava de uma execução por conversa;
- registro de execuções e cancelamento;
- limpeza no encerramento;
- tradução de eventos para a UI;
- persistência do histórico **visual**;
- métricas por execução.

Pode ser delegado ao Claude Code (C):

- o loop agente/ferramentas;
- o contexto real (transcrição);
- compactação, prompt caching, subagentes, permissões e estimativa de custo.

Delegar o contexto exige parar de reenviar histórico como texto.

---

## 2. Execução e processos

### 2.1 Estado atual (ancorado no código)

- `main/features/claude-accounts/infrastructure/ClaudeCliProcess.ts`:
  - `spawn` com `stdio: ['ignore','pipe','pipe']`, sem `detached` (linhas 19-23);
  - o único encerramento é o timer de inatividade com `SIGTERM` (linhas 27-31). Pelos docs, SIGTERM deixa o turno "unfinished… no result";
  - não há `AbortSignal`, e o `child` não é exposto a ninguém.
- `main/features/claude-accounts/infrastructure/ClaudeExecutionStrategy.ts` linhas 129-141: o prompt inteiro, já com histórico e "instruções do sistema", vai como **argumento** depois de `-p`.
- `main/features/chat-ux/ipc/BentoChatIpcController.ts` linhas 78-110: `ipcMain.handle` espera a execução inteira. Não há canal de cancelamento.
- `main/bootstrap/index.ts` linhas 100-110 e `main/bootstrap/MainContainer.ts` linhas 243-246: o `shutdown()` encerra o Theia e as views, mas **não** os processos `claude`, e depois chama `app.exit(0)`.
- `renderer/features/chat-ux/hooks/useDropClosedTabChats.ts`: fechar a aba apaga o estado local e não avisa o main.

### 2.2 Processo novo por mensagem vs processo persistente

**A) Processo por mensagem + `--resume`** (opcode A; recomendado pela própria doc para scripts B)

- Prós: simples; o crash de uma execução não afeta as outras; nenhum processo ocioso consumindo RAM; cancelamento = sinal no processo.
- Contras:
  - o custo de inicialização se repete a cada mensagem: carregar settings, hooks `SessionStart`, conectar MCP (até `MCP_TIMEOUT`, 30 s padrão, quando há `--mcp-config` B), varrer skills e plugins;
  - o resume relê o JSONL (D: custo de I/O desprezível até sessões grandes);
  - não é possível mandar mensagens no meio de um turno (steering).

**B) Processo persistente por conversa** (`--input-format stream-json`; é o que o Agent SDK faz, A)

- Prós: inicialização uma vez só; `interrupt()` limpo sem matar o processo; `setModel()` em tempo de execução; `getContextUsage()`; mensagens enfileiradas com `priority`.
- Contras:
  - um processo ocioso por aba (D: medir RSS do `claude` ocioso; estimo centenas de MB, falta medir);
  - a semântica de fila/steering/interrupção é complexa (as cerca de 12,5 mil linhas do `claude-agent-acp` são evidência A);
  - controlar o protocolo de controle cru sem o SDK não é documentado oficialmente (D; só o SDK o documenta indiretamente).

**Recomendação (C):** ficar em A agora, com `--session-id`/`--resume`, registro de execuções e cancelamento limpo, porque isso resolve 80% dos problemas com risco baixo. Reavaliar B depois de medir (etapa 6), de preferência via Agent SDK, com política de ociosidade: fechar o stdin após N minutos sem uso e retomar com `resume` na próxima mensagem. É o que o `claude-agent-acp` faz para "idle compaction" e reconexão (A, há `src/idle-compaction.ts` e `src/resumed-session.ts` no repositório).

### 2.3 Cancelamento real: sequência recomendada

Base: docs (B) e o comportamento do SDK (A).

1. O renderer chama `chat:cancel-run(runId)`. O main marca a Run como `cancelling` e responde na hora.
2. O main envia **SIGINT** ao processo `claude`, o que termina o turno de forma limpa e registra o resultado na sessão (B).
3. Período de graça de 3 a 5 s esperando `close` (D: confirmar empiricamente que, com `-p` e entrada texto, o SIGINT encerra o processo depois do turno; uma issue pública relata que, com `stream-json` de entrada, o processo continua pronto para a próxima entrada).
4. Se não saiu, **SIGTERM**: o CLI mata a árvore dos comandos Bash, roda `SessionEnd` e não faz nova requisição ao modelo (B).
5. Se ainda não saiu em 5 s, **SIGKILL no grupo** (`process.kill(-pid, 'SIGKILL')`), o que exige `spawn(..., { detached: true })`. Esse é o mesmo padrão do `TheiaBackendProcessManager` (A). O `detached` também garante que um SIGKILL no grupo pegue netos (servidores MCP stdio, Bash) caso o CLI morra sem limpar (C).

**"Não gastar tokens":** tokens de uma requisição já em voo não voltam. O que se garante é **nenhuma requisição nova depois do cancel** (B para SIGTERM; D para o tempo exato do SIGINT). Por isso a ordem é interromper primeiro e matar depois. O `--max-budget-usd` (somente `-p`, B) serve como rede de segurança contra execuções descontroladas (C: por exemplo, um teto configurável por execução).

### 2.4 Órfãos e ciclo de vida do Electron

- `before-quit` / `window-all-closed`: chamar `runRegistry.shutdown()` **antes** de `app.exit(0)`. Ele dispara a sequência SIGINT → SIGTERM → SIGKILL em paralelo, com teto de cerca de 3 s no quit. Como `app.exit` não espera Promises, é preciso usar `event.preventDefault()` no `before-quit`, aguardar o shutdown e então sair (C). Hoje `bootstrap/index.ts` chama `app.exit(0)` de forma síncrona.
- Fechar uma aba (`useDropClosedTabChats`) deve chamar `cancelRunsForConversation(tabId)` no main (C).
- Recarregar ou fechar a janela (`webContents` `destroyed`/`render-process-gone`) **não** deve matar execuções por padrão. Elas continuam no main e podem ser reanexadas por snapshot e replay (ver 4.5). Uma política opcional é cancelar depois de N segundos sem nenhum assinante (C).
- O registro deve ser a **única** forma de spawnar o `claude` para o chat. A execução de `/usage` (`formatAccountUsageSummary`) e o login (`ClaudeAccountLoginRunner`, que já usa `detached: true`) ficam fora ou entram com outro tipo (C).

### 2.5 Associação processo ↔ conversa/aba/requisição

Cada Run deve guardar `{ runId (UUID gerado no renderer), conversationId (hoje a aba/sessionKey), turnId, accountId, cwd, model, pid, claudeSessionId, startedAt, state }`. O `requestId` atual (`sessionKey|turnId`, em `renderer/features/chat-ux/hooks/chatActivity.ts`) vira `runId` + `conversationId` explícitos, sem parsing de string com separador (C).

### 2.6 Timeouts e falhas

- Manter o timeout de **inatividade**, mas:
  - (a) ignorar o tempo em que há `system/api_retry` (o CLI está esperando de propósito);
  - (b) não matar durante a "espera de trabalho em background" pós-`result`. Quando chega o `result`, a resposta já pode ser entregue à UI e o processo continua sob supervisão (B para o comportamento; C para a política).
- Separar os códigos de falha: `spawn_failed`, `auth_failed` (de `api_retry.error`), `rate_limited`, `timeout_inactivity`, `cancelled`, `cli_error` (do `result.is_error`/`subtype`), `exit_nonzero` (C).

### 2.7 Padrões: o que agrega e o que é excesso

- **Process Manager / Registry** (opcode A, SDK A): **agrega**. É o núcleo da correção.
- **Job/Run lifecycle com máquina de estados explícita** (Codex turn/item B, ACP B): **agrega**, implementado como união discriminada + função `transition()`. Ver 4.6.
- **Command** (`StartRun`, `CancelRun` como objetos): leve. Agrega apenas como DTOs validados por zod nos canais IPC, que o Bento já usa (C).
- **Actor Model** (uma "mailbox" por conversa): a ideia é útil (serializar comandos por conversa), mas uma biblioteca de atores é excesso. Um `Map<conversationId, ConversationRuntime>` com estado síncrono resolve, porque o Node é single-threaded (C).

---

## 3. Sessões e contexto

### 3.1 Estado atual

- O histórico enviado é montado por `buildChatHistory` (`renderer/features/chat-ux/hooks/chatTypes.ts` linhas 110-122) e cortado em 6 mensagens em `buildEnrichedPrompt` (`ClaudeExecutionStrategy.ts` linhas 39-61). Tudo vai concatenado no argumento `-p`.
- As "Instruções do sistema" também vão no texto do prompt, e não via `--append-system-prompt` (linhas 46-48).
- O "Contexto %" é `chars / 4000` (`useBentoChatController.ts` linhas 35 e 217-223). É cosmético.
- O `/compact` só substitui os turnos locais por um turno de sistema (linhas 134-147). O Claude não fica sabendo.

### 3.2 Persistência e retomada com o Claude Code

Proposta (B para o mecanismo, C para a política):

1. Na **primeira** mensagem de uma conversa, o Bento gera um UUID e passa `--session-id <uuid>`. Assim não é preciso esperar o `system/init` para saber o ID, e a persistência pode acontecer antes do spawn.
2. Nas **seguintes**, passa `--resume <uuid>` e **não reenvia histórico**.
3. Confirma o ID pelo `session_id` do `system/init`/`result` (B). Se divergir, registra um aviso e passa a usar o do evento.
4. Persiste no main um `ConversationRecord` com `{ conversationId, claudeSessionId, accountId, cwd, model, effort, createdAt, lastRunAt, totals }` (C).
5. Depois de reiniciar o app, reabrir a aba carrega o registro, e a próxima mensagem usa `--resume`. O histórico **visual** vem do armazenamento do próprio Bento (a lista de `ChatTurn`), não do JSONL, porque o formato é interno (B). Uma alternativa é `getSessionMessages()` do SDK (B).

Casos de borda:

- **Troca de conta no meio da conversa:** a transcrição está no `CLAUDE_CONFIG_DIR` da conta antiga, e `--resume` na conta nova não a encontra (B para a localização; D para o comportamento exato de erro). Política: conversa presa à conta. Trocar de conta inicia uma sessão nova com resumo/histórico em texto como ponte (o comportamento atual vira fallback) (C).
- **Falha `No conversation found with session ID`** (B): fazer fallback para sessão nova + histórico em texto, sem quebrar a UI (C).
- **Retenção:** a limpeza de 30 dias pode apagar transcrições de conversas antigas. O fallback acima cobre esse caso (B + C).
- **Dois processos na mesma sessão** corrompem a transcrição (B). A trava por conversa (seção 6) é obrigatória antes de ligar o `--resume`.

### 3.3 Histórico visual vs contexto enviado

Deixar explícito no modelo de domínio (C):

- `ChatTurn` é a apresentação: prompt, texto final, atividades e métricas.
- A transcrição do Claude é o contexto real: ferramentas, resultados, resumos de compactação.

A UI não deve inferir contexto a partir do que mostra. Hoje `contextUsagePercent` faz exatamente isso.

### 3.4 Compactação

- **Auto-compact:** é do próprio Claude Code. Em `-p`/SDK o padrão é `auto` e pode ser ajustado com `--autocompact` (B, help local e headless).
- **`/compact` manual:** enviar `/compact [instruções]` como prompt numa execução `-p --resume` (D: a doc lista os comandos que funcionam em `-p` e não cita `/compact` explicitamente; validar com um teste barato). Se não funcionar, a alternativa é `/clear` (nova sessão) + resumo, ou a via SDK.
- A UI deve mostrar o compact como um evento (o CLI emite mensagens de compactação; o `claude-agent-acp` tem `src/context-compaction.ts`, A) em vez de apagar os turnos visuais (C).
- Custo: "`/compact` reads the conversation it summarizes" e fica mais barato com cache quente (B).

### 3.5 Contabilização real de tokens e contexto

Do `stream-json` (B; os campos são os mesmos do SDK, porque o SDK só parseia o stdout do CLI, A):

- **Por execução:** usar `result.total_cost_usd`, `result.modelUsage[model].{inputTokens, outputTokens, cacheReadInputTokens, cacheCreationInputTokens, costUSD, contextWindow}`, `result.duration_ms`, `duration_api_ms`, `num_turns` e `permission_denials`.
- **Tamanho do contexto atual (aproximação):** no último `assistant` do loop principal (`parent_tool_use_id == null`), `usage.input_tokens + cache_read_input_tokens + cache_creation_input_tokens`, dividido por `modelUsage[model].contextWindow` (C; o SDK oferece `context_usage`/`getContextUsage()`, que é o valor oficial, B).
- **Atenção:** ao retomar, `total_cost_usd` e `modelUsage` são cumulativos da sessão (B). Para ter o gasto da execução, calcular a diferença em relação ao `result` anterior guardado no `ConversationRecord` (C).

### 3.6 Evitar reenvio e um bug latente de tamanho

- Com `--resume`, o reenvio de histórico desaparece.
- **Bug latente:** no Linux, um **único** argumento de `execve` é limitado a `MAX_ARG_STRLEN` = 32 páginas = 128 KiB. Prompts com histórico de 6 mensagens longas (por exemplo respostas de code review) podem gerar `E2BIG` no `spawn` (D: limite padrão do kernel Linux; não reproduzi aqui). Além disso, o argumento aparece em `ps` para outros usuários locais.
- **Correção:** enviar o prompt por **stdin**. O `-p` lê stdin, com teto de 10 MB (B). Isso pede `stdio: ['pipe','pipe','pipe']` e `child.stdin.end(prompt)` (C).

### 3.7 Custo/benefício rigoroso de `--resume` em modo `-p`

O que muda por requisição ao modelo:

- **Hoje:** cada `claude -p` novo manda o prompt de sistema + ferramentas + CLAUDE.md/memória + um prompt com até 6 mensagens em texto.
  - O prefixo de sistema/ferramentas pode vir do cache se outra execução no mesmo diretório o aqueceu dentro do TTL (B: escopo por máquina+diretório; o snapshot de git precisa bater).
  - O histórico em texto é **conteúdo novo** a cada vez, sem cache, porque o texto muda (C).
  - O Claude **perde os resultados de ferramentas** anteriores e tende a reler arquivos, o que gera mais chamadas e mais tokens (C, consistente com "subagent/ferramentas consomem contexto", B).
- **Com `--resume`:** a requisição carrega a transcrição completa (incluindo resultados de ferramentas), que é **maior**. Porém:
  - (a) o prefixo é idêntico ao da última requisição, então é lido do cache a cerca de 10% do preço de input enquanto estiver dentro do TTL (1 h na assinatura, B);
  - (b) o prompt de sistema fica "congelado" pelo snapshot (B), o que evita perdas de cache por mudança de git status;
  - (c) a auto-compactação limita o crescimento (B).
- **Quando o resume é pior:** depois de mais de 1 h ociosa (cache frio), o primeiro turno relê toda a transcrição sem cache (B: "Resuming a session… after a long break"). Também quando a conversa acumulou muito contexto irrelevante. Mitigação: oferecer "nova conversa" e `/compact` na UI e mostrar o contexto real (C).
- **Conclusão (C, a validar com métricas da etapa 0):** para conversas de várias mensagens em sequência, o `--resume` deve reduzir custo (cache) e chamadas de ferramenta (contexto completo), e ainda melhora a qualidade. Para mensagens avulsas espaçadas por horas, a diferença é pequena. **Medida de sucesso:** relação `cacheReadInputTokens / (inputTokens + cacheCreationInputTokens)` por execução e `num_turns`/nº de `Read` por mensagem, antes e depois.

---

## 4. Streaming

### 4.1 Estado atual

- O texto final só chega no `resolve` do `invoke`.
- As atividades chegam pelo canal `bento:chat:activity` como `ChatActivity` sem número de sequência.
- O `ClaudeStreamParser` já recebe `stream_event` (`content_block_start`/`stop`), mas ignora `text_delta` (linhas 138-154).
- O `useChatActivityStream()` é chamado **dentro** de `useBentoChatController` (linha 47). Cada instância do controller registra um listener global. Com duas instâncias montadas, cada evento é aplicado duas vezes, o que é idempotente por id mas desperdiça trabalho (C).

### 4.2 Protocolo de eventos proposto (main → renderer)

Inspirado no ACP (B), no UI Message Stream da Vercel (B) e nos items do Codex (B). Envelope:

```ts
type RunEvent = {
  runId: string;
  conversationId: string;
  seq: number;          // monotônico por run, começa em 1
  at: number;           // Date.now() no main
  body:
    | { type: 'run.state'; state: RunState; reason?: string }
    | { type: 'session'; claudeSessionId: string; model: string; capabilities?: string[] }
    | { type: 'text.delta'; partId: string; delta: string }           // stream_event text_delta (loop principal)
    | { type: 'text.done'; partId: string; text: string }             // assistant final daquele bloco
    | { type: 'thinking'; partId: string; state: 'running' | 'done' } // sem conteúdo
    | { type: 'tool'; activity: ChatActivity }                        // reaproveita o tipo atual
    | { type: 'status'; activity: ChatActivity }                      // "Aguardando o modelo", hooks, retry
    | { type: 'retry'; attempt: number; maxRetries: number; delayMs: number; error: string }
    | { type: 'usage'; snapshot: RunUsage }                           // do result
    | { type: 'result'; text: string; isError: boolean; subtype: string };
};
```

Regras (C):

- `seq` por run permite detectar lacunas e fazer replay.
- `partId` vem do `index` do bloco no `stream_event` combinado com o `message.id`. Texto, ferramenta e status ficam em partes separadas, como no AI SDK.
- `stream_event` só existe para o loop principal: "`parent_tool_use_id` is always null: stream events are emitted for the main session only" (B). Subagentes aparecem por `assistant`/`user` com `parent_tool_use_id` (B), que o parser atual já usa para aninhar.
- O texto final continua a vir do `result`, que é o autoritativo. Os deltas servem só de apresentação, e no `result` o texto acumulado é substituído pelo final (C).

### 4.3 Batching e backpressure

- **No main:** acumular deltas e enviar em lote a cada cerca de 30-50 ms ou 4 KB (`webContents.send('bento:chat:events', RunEvent[])`). Isso reduz o custo de IPC/structured clone (C). O próprio CLI "waits up to 30 seconds for queued output to drain" se o leitor é lento (B), e o Node aplica backpressure no pipe, então ler o stdout continuamente já basta.
- **No renderer:** o listener (um só, global, registrado no bootstrap do renderer e não em cada hook) escreve num buffer por run e agenda **um** `requestAnimationFrame` para aplicar tudo ao store e notificar uma vez (C). O React 18 já agrupa atualizações automaticamente, mas o custo maior está em recriar `turns.map(...)` a cada delta, por isso o rAF.
- O `useSyncExternalStore` continua adequado (o padrão atual é bom, B/C). O ganho vem de seletores mais finos: assinar a sessão da aba e, idealmente, o turno ativo, em vez de todas as sessões (`listeners.forEach` em `chatSessionStore.ts` notifica todo mundo).

### 4.4 `webContents.send` vs MessagePort

- `webContents.send` com lote e `seq` basta (C).
- `MessageChannelMain` por run ("reply streams", B) dá isolamento e o evento `close`, mas exige o encaminhamento pela preload com `contextIsolation` (B) e não sobrevive a um reload da janela. Fica como **opcional**, apenas se o volume de eventos virar problema medido (C).

### 4.5 Fora de ordem, perdas e replay

- Eventos de um mesmo `webContents` chegam em ordem. Ainda assim, há perdas reais quando o renderer recarrega, a aba remonta ou o listener ainda não foi registrado no primeiro evento (C).
- O main guarda um `RunLog` limitado (por exemplo, os últimos 2.000 eventos ou o estado compactado: texto acumulado + atividades) por run ativa ou recente.
- Fornecer `chat:get-run-snapshot(runId)` → `{ state, lastSeq, text, activities, usage }`. O renderer, ao montar ou ao detectar lacuna (`seq` > `lastSeq + 1`), pede o snapshot e descarta eventos com `seq <= lastSeq` (C, mesmo princípio do `log?follow=true` do OpenCode B e do `resumeStream` do AI SDK B).

### 4.6 Máquina de estados da execução

```mermaid
stateDiagram-v2
    [*] --> queued: submit (runId)
    queued --> starting: trava da conversa adquirida
    starting --> running: spawn ok / 1º byte stdout
    starting --> failed: spawn_failed / binário ausente
    running --> streaming: text.delta
    streaming --> running: content_block_stop / tool_use
    running --> finishing: evento result
    streaming --> finishing: evento result
    finishing --> completed: processo saiu (code 0)
    finishing --> completed: espera de background excedida (desanexa)
    running --> cancelling: cancel(runId)
    streaming --> cancelling: cancel(runId)
    queued --> cancelled: cancel antes de iniciar
    cancelling --> cancelled: saiu após SIGINT/SIGTERM/SIGKILL
    running --> failed: result.is_error / exit != 0
    running --> timed_out: inatividade (fora de retry)
    timed_out --> [*]
    completed --> [*]
    cancelled --> [*]
    failed --> [*]
```

A implementação recomendada é uma união discriminada + `transition(state, event)` pura, testável com Vitest. O **XState (5.33.5) é excesso agora**: são cerca de 8 estados sem paralelismo nem hierarquia. Ele passa a valer se entrar o processo persistente com fila e steering (C).

### 4.7 Ferramentas e subagentes na UI

- Manter o modelo atual de `ChatActivity` com `parentId` (bom, A no próprio Bento) e acrescentar:
  - `startedAt`/`endedAt` para mostrar a duração;
  - `kind: 'agent'` com contagem de filhos;
  - o resultado resumido apenas para erros.
- Com `--forward-subagent-text`, o texto dos subagentes fica disponível (B). Vale só num painel "detalhes", porque aumenta o volume de eventos (C).
- Para o Skill/forked skill iniciado por `/<skill>` no prompt, os eventos vêm com `parent_tool_use_id` prefixado por `forked-command-` e chegam **todos de uma vez no fim** (B). Isso explica feeds "parados" com skills.

---

## 5. Separação de responsabilidades

### 5.1 Diagnóstico

O fluxo "execução do Claude" hoje atravessa um hook React (`appendTurn` controla `isSending`, monta histórico e chama o IPC), um handler `invoke` (que segura a Promise) e uma strategy (que segura o processo). **Nenhuma camada é dona da execução.** O hook é quem mais sabe e é justamente quem pode desmontar.

### 5.2 Organização proposta

```mermaid
flowchart LR
  subgraph Renderer
    UI[Componentes React<br/>BentoChatDrawer, ChatActivityFeed]
    Hook[useBentoChatController<br/>só lê/despacha]
    Store[ChatStore externo<br/>conversas, turnos, runs, seq]
    Bridge[chatClient<br/>único listener de eventos]
  end
  subgraph Preload
    API[window.bentoApi.chat<br/>submit, cancel, snapshot, onEvents]
  end
  subgraph Main
    IPC[BentoChatIpcController<br/>validação zod, sem lógica]
    Svc[ChatRunService<br/>casos de uso: submit/cancel/snapshot]
    Reg[RunRegistry<br/>Map runId→Run, Map conversa→run ativa]
    Conv[ConversationRepository<br/>JSON por workspace, escrita atômica]
    Rt[ClaudeAccountRuntimeService<br/>credenciais + strategy]
    Ad[ClaudeCliAdapter<br/>args, spawn, sinais, stdin]
    Parser[ClaudeStreamParser<br/>stream-json → RunEvent]
    Log[BentoDiagnosticsLogger<br/>run.* estruturado]
  end
  CLI[[claude -p --resume ...]]
  UI --> Hook --> Store
  Hook --> API
  Bridge --> Store
  API <--> IPC
  IPC --> Svc
  Svc --> Reg
  Svc --> Conv
  Svc --> Rt --> Ad --> CLI
  CLI --> Ad --> Parser --> Reg
  Reg -- RunEvent[] em lote --> IPC -- webContents.send --> API --> Bridge
  Reg --> Log
```

Responsabilidades (C):

- **ClaudeCliAdapter:** evolução de `ClaudeCliProcess.ts`. Monta os args (`--session-id`/`--resume`, flags de carga), faz o spawn com `detached`, escreve o prompt no stdin, implementa `interrupt()` (SIGINT) e `kill()` (escalonado), e emite linhas. Não sabe nada de IPC.
- **ClaudeStreamParser:** mantém o que já existe e passa a emitir `RunEvent` (texto, uso, sessão, retry). É puro e testável, como já é hoje.
- **RunRegistry:** dono das Runs e da regra de uma execução ativa por conversa. Guarda o log/snapshot e faz `shutdown()`.
- **ChatRunService:** orquestra os casos de uso e decide entre `--resume` e o fallback.
- **ConversationRepository:** segue o padrão já existente em `JsonFileClaudeAccountRepository.ts` (A no próprio Bento).
- **Renderer:** o store é a fonte de verdade da UI e é alimentado só por eventos. O hook vira um *view-model* fino.

### 5.3 Avaliação de padrões

- **Hexagonal / Ports & Adapters:** **já está parcialmente presente** (`ClaudeExecutionStrategy`, gateways do `core-domain`). Basta manter um port `ClaudeRunner` com dois adapters (CLI agora, SDK depois). Isso viabiliza a etapa 6 sem reescrever o resto (C). Mais camadas que isso é excesso.
- **DDD:** só a linguagem ubíqua (Conversation, Run, Turn, Session). Agregados e eventos de domínio formais são excesso para um app desktop de um usuário (C).
- **CQRS:** na forma leve, **sim**: comandos (`submit`, `cancel`) separados das consultas/streams (`onEvents`, `snapshot`). É exatamente o que falta hoje, porque o `invoke` mistura os dois. CQRS com event store separado é excesso (C).
- **Event-Driven:** **sim**, internamente no main (`Run` → assinantes: IPC, logger, persistência). Um `EventEmitter` tipado basta (C).
- **State Machine:** **sim**, por Run (4.6). XState só no futuro (C).
- **Repository:** **sim**, para `ConversationRecord` (C).
- **DI:** o `MainContainer` já faz composição manual. Um container de DI (inversify/tsyringe) seria excesso (C).

---

## 6. Concorrência e integridade

### 6.1 O bug do `dispatchPrompt`

- `sendCurrentDraft` checa `isSending` (`useBentoChatController.ts` linhas 168-170), mas `dispatchPrompt` (linhas 204-215) chama `appendTurn` direto.
- Duas execuções na mesma aba fazem com que a primeira a terminar execute `finally { isSending: false }` (linha 128) enquanto a outra ainda corre.
- Com `--resume`, isso ainda gravaria duas vezes a mesma transcrição (B: "messages… can be missing").

### 6.2 Correção em duas camadas (C)

1. **Renderer (UX):** um único `submit(conversationId, prompt, origin)` no store, fora do hook. Ele checa e marca o estado de forma **síncrona** (`activeRunId !== null`, que vira `queued`). Em JavaScript não há corrida entre o check e o set dentro do mesmo tick, então isso basta e não precisa de mutex.
   - Para o `dispatchPrompt` (botões de code review), há três políticas:
     - (a) **enfileirar** (FIFO por conversa, padrão "queue" do Cline, A);
     - (b) rejeitar com aviso "aguarde a resposta atual";
     - (c) abrir **outra conversa** dedicada.
   - Recomendo (a) com fila visível e cancelável, limitada a 1-3 itens.
2. **Main (autoridade):** `RunRegistry.start()` recusa com `CONVERSATION_BUSY` se a conversa tem uma Run não terminal, ou enfileira se a política for fila. Isso protege contra dois renderers, reloads e bugs futuros.
3. **Idempotência:** o `runId` é gerado no renderer (`crypto.randomUUID()`). Se o main recebe o mesmo `runId` duas vezes (clique duplo, StrictMode, retry de IPC), devolve a Run existente (C).

### 6.3 Por que `async-mutex`/`p-queue` não são necessários agora

O estado é mantido no processo main, que é single-threaded. A trava é um campo `activeRunId` no `ConversationRuntime`, verificado e atribuído sem `await` no meio. Uma fila por conversa é um array (C). As bibliotecas passam a fazer sentido só se a orquestração ganhar `await`s entre o check e o set, por exemplo para ler o repositório do disco antes de marcar. Nesse caso, marcar primeiro e ler depois.

### 6.4 React: unmount, StrictMode e efeitos

- Como a execução sai do hook, um unmount não perde mais o fim da Run. O resultado cai no store por evento, independentemente do componente (C).
- **StrictMode** (ativo em `renderer/main.tsx`) monta, desmonta e remonta efeitos em dev. Os listeners IPC devem ser registrados **uma vez fora do React** (no `chatClient`) ou com cleanup correto. O atual tem cleanup, mas é registrado por instância (C).
- **Erro "Should have a queue" (#311):** a documentação do React aponta hooks chamados condicionalmente ou fora de ordem como causa mais comum. Outras causas relatadas: Suspense/`use` no mount, error boundaries e bibliotecas que misturam estado ([React #311](https://es.react.dev/errors/311), [issue 16582](https://github.com/facebook/react/issues/16582)) (B/A).
  - Uma varredura rápida não encontrou hooks depois de `return` em `BentoChatDrawer.tsx` (o hook está na linha 38 e o `return null` na 69) nem em `ProjectIdeShellPage.tsx`. **Causa não provada (D).**
  - Para investigar: build de dev com stack completa; verificar se há duas cópias de React no bundle (`npm ls react`); checar componentes renderizados condicionalmente que trocam de tipo com a mesma `key`; e o HMR do electron-vite (erros só em dev apontam para isso).

### 6.5 Modelo voltando ao padrão (achado 8)

`activeModel` é `useState(DEFAULT_CLAUDE_MODEL_ID)` dentro de `useClaudeAccountsController` (`renderer/features/claude-accounts/hooks/useClaudeAccountsController.ts` linha 46), instanciado por página. Ao remontar (troca de janela/página), o estado reinicia. A solução é mover o modelo para um store externo, persistido por conversa (`ConversationRecord.model`) com fallback por conta (C). Trocar o modelo de uma conversa existente invalida o cache (B), então vale avisar na UI quando o cache provavelmente ainda está quente (C).

---

## 7. Tokens e eficiência

### 7.1 Onde está o custo hoje (achado 6)

Não há duplicação. O custo vem de cada `claude -p` novo: prompt de sistema, ferramentas, CLAUDE.md, memória, descrições de skills, hooks `SessionStart` e MCP do projeto (B: "Before you type" em context-window). A isso se somam o histórico em texto sem cache e a releitura de arquivos.

### 7.2 Otimizações sem perder funcionalidade

**1. `--resume`** (3.7). Maior ganho esperado (C/D).

**2. Prompt por stdin** (3.6). Corrige um bug e não muda custo (C).

**3. `--append-system-prompt`** para as "instruções do sistema", no lugar do texto no prompt.
- O prompt de sistema é registrado no snapshot da sessão (B), em vez de entrar repetido em cada mensagem (C).
- Atenção: no resume, o texto é congelado até a compactação, salvo `--system-prompt-snapshot off` (B).

**4. MCP.**
- Medir pelo `system/init` (`mcp_servers`, `tools`).
- Se o projeto tem `.mcp.json` com servidores que o chat não usa, aplicar `--strict-mcp-config --mcp-config <json só com o necessário>` (B).
- Com tool search (padrão), o custo de contexto das definições já é baixo (B). O ganho maior está no **tempo de inicialização** e na conexão dos servidores (C).

**5. `--setting-sources`.**
- Limitar a `project,local` ou `user,project` para não carregar hooks/plugins do usuário que não fazem sentido no Bento (B para a flag; C para a escolha).
- Cuidado: as skills do usuário e o CLAUDE.md global vêm de `user`. Se o comportamento esperado é "igual ao terminal", manter tudo (C).

**6. `--bare`.** **Não usar com OAuth** (B, help local). Para contas por API key (`AnthropicApiStrategy` hoje chama a API direta, sem ferramentas) poderia ser útil se essas contas também passarem pelo CLI (C).

**7. `--exclude-dynamic-system-prompt-sections`.** Melhora o reuso de cache entre sessões novas no mesmo diretório (B). Útil para conversas novas e "dispatches" avulsos de code review (C).

**8. Subagentes.**
- Cada subagente tem o próprio contexto e cache (TTL de 5 min), separado do pai (B).
- A UI deve mostrar o custo dos subagentes pelo `modelUsage` (inclui subagentes, B) em comparação com o `usage` (só o loop principal).
- Para limitar, use as opções de profundidade, concorrência e gasto do SDK (B, "cap subagent depth, concurrency, and spend") ou o `--max-budget-usd` (B).

**9. Code review (dispatch).**
- Prompts avulsos podem rodar como sessão **nova** e independente (sem histórico do chat) com `--no-session-persistence`, se não forem retomados (B para a flag; C para a política).
- Ou, ao contrário, ir para a sessão da conversa da aba, para que o Claude tenha o contexto. A decisão é de produto (C).

**10. Modelo e effort.**
- Escolher no início e evitar trocas no meio (B: a troca de modelo invalida o cache).
- Corrigir o reset do modelo (6.5) evita trocas involuntárias (C).

**11. Background.**
- O `claude -p` pode ficar vivo até 10 min esperando trabalho em background (B).
- Mostrar "trabalho em segundo plano" na UI e oferecer cancelar. Opcionalmente, definir `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` menor no ambiente das execuções do chat (B para a variável; C para o valor).

### 7.3 Monitoramento

O monitoramento por conversa, execução e agente vem do `result` (7.1/3.5): `modelUsage` por modelo, com subagentes e compactação incluídos. Por agente individual, só via eventos OTel `api_request` com `query_source` (B) ou somando o `usage` das mensagens `assistant` com `parent_tool_use_id` (sem o output real, porque é placeholder, B).

---

## 8. Observabilidade

### 8.1 Log estruturado por execução

Via `BentoDiagnosticsLogger`, que já existe (C). Um evento por transição:

- **`run.submitted`:** `runId`, `conversationId`, `origin` (`draft`/`dispatch`), `promptChars`, hash do prompt (sha1 dos primeiros 200 chars, para detectar duplicatas sem vazar conteúdo).
- **`run.spawned`:** `pid`, `spawnMs` (do spawn ao primeiro byte do stdout), args **sem** o prompt.
- **`run.init`:** `initMs`, `claudeSessionId`, `model`, `claude_code_version`, nº de `tools`, `mcp_servers` com status, nº de `skills`, `plugin_errors`.
- **`run.first_token`:** `ttft_ms` do `stream_event message_start` (campo `ttft_ms`, B) e o TTFT de parede medido pelo Bento.
- **`run.tool`:** nome, `durationMs` e erro, calculados por `tool_use` → `tool_result`.
- **`run.retry`:** dados do `system/api_retry`.
- **`run.result`:** `subtype`, `is_error`, `duration_ms`, `duration_api_ms`, `num_turns`, `total_cost_usd`, `modelUsage`, `permission_denials.length` e nº de subagentes.
- **`run.ended`:** estado final, `exitCode`, `signal`, `cancelReason`, `wallMs`.
- **`run.duplicate_suspect`:** mesmo `conversationId` + hash em menos de 2 s (C; é a métrica da auditoria transformada em alarme).

Para diagnosticar "carregando muito tempo", o log já diz se o tempo foi gasto em spawn, init (hooks/MCP), espera do modelo (retry?), ferramenta ou espera de background (C).

### 8.2 OpenTelemetry

- **No Bento (Electron):** um SDK OTel completo + coletor é **excesso** para um app desktop de um usuário (C). Os logs JSONL com `runId`/`conversationId` como IDs de correlação resolvem.
- **Telemetria nativa do Claude Code:** existe e é rica (B), mas exige um coletor OTLP. O exporter `console` provavelmente escreve no stdout, o que **contaminaria o `stream-json`** (D: não verificado; não usar o console exporter nas execuções do chat).
- Uso recomendado: ligar sob demanda (modo diagnóstico) com `OTEL_EXPORTER_OTLP_ENDPOINT` para um coletor local e `OTEL_RESOURCE_ATTRIBUTES=bento.run_id=<runId>,bento.conversation_id=<id>` para correlacionar com os logs do Bento (B para o mecanismo; C para o uso).

---

## 9. Bibliotecas por categoria

### 9.1 Agentes/execução: Agent SDK vs spawn manual do CLI

Comparação honesta (C, com fatos B/A):

**Cancelamento**
- Spawn manual (atual): sinais (SIGINT/SIGTERM/SIGKILL); é preciso implementar o escalonamento.
- Agent SDK 0.3.337: `interrupt()` (receipt) e `close()` com escalonamento pronto (A).

**Processo persistente**
- Spawn manual: possível com `--input-format stream-json`, mas o protocolo de controle não é documentado para uso cru (D).
- Agent SDK: suportado e documentado (B).

**Sessões**
- Spawn manual: `--session-id`/`--resume` (B).
- Agent SDK: `resume`/`sessionId`/`forkSession` + `listSessions`/`getSessionMessages` (B).

**Contexto real**
- Spawn manual: calcular a partir do `usage` (C).
- Agent SDK: `getContextUsage()`/`context_usage` (B).

**Tipos**
- Spawn manual: manter tipos próprios do `stream-json`.
- Agent SDK: tipos oficiais (`sdk.d.ts` com mais de 11 mil linhas).

**Dependência e build**
- Spawn manual: nenhuma.
- Agent SDK: ESM puro; binários opcionais de cerca de 428 MB, evitáveis com `pathToClaudeCodeExecutable` (A).

**Acoplamento de versão**
- Spawn manual: o CLI do usuário pode mudar o formato; o parser atual é tolerante.
- Agent SDK: SDK e CLI precisam ser compatíveis (o SDK tem `capabilities` para detecção).

**Termos de uso**
- Spawn manual: o Bento executa o CLI que o usuário instalou e logou. É o mesmo uso que o terminal (D: confirmar a política para ferramentas pessoais/internas).
- Agent SDK: a doc proíbe, "unless previously approved", oferecer login claude.ai em produtos de terceiros construídos com o SDK (B). Para uma ferramenta interna/pessoal o enquadramento é incerto (D: consultar os termos e a equipe).

**Recomendação (C):** **não migrar agora.** Fazer as etapas 1-5 com o CLI (baixo risco e independentes do SDK) atrás de um port `ClaudeRunner`. Avaliar o SDK na etapa 6 se e quando o processo persistente for desejado, depois de esclarecer o ponto de termos de uso. Quem usa SDK com login de assinatura em código aberto (`claude-agent-acp`, `claudecodeui`, A) mostra viabilidade técnica, mas não prova a situação contratual.

### 9.2 Demais categorias

- **Streaming LLM / estado conversacional:**
  - `ai` (Vercel) 7.1.3: usar como **referência de modelo** (parts, status), não como dependência. O `useChat` pressupõe transporte HTTP/SSE e um modelo de mensagens próprio (C).
  - `@agentclientprotocol/sdk` 2.13.2 + `claude-agent-acp` 0.115.1: opção arquitetural futura de "Bento como cliente ACP" (C/D).
- **Máquinas de estado:** função pura agora; `xstate` 5.33.5 só com processo persistente e fila (C).
- **Processos:**
  - `child_process` nativo + `detached` + `process.kill(-pid)`, padrão já presente no Bento (A).
  - `tree-kill` 1.2.2: desnecessário em Linux/macOS com grupo de processos. Útil no Windows se o Bento um dia rodar lá (C).
  - `execa` 10.2.1 exige Node >= 22. O Electron 35 embute Node 22 (D: confirmar a versão exata), mas o ganho é marginal em relação ao nativo (C).
- **IPC:** `ipcMain.handle` para comandos + `webContents.send` para eventos. `MessageChannelMain` é opcional (B/C). Validar payloads com zod, como já é feito (A no Bento).
- **Filas/concorrência:** `p-queue`/`async-mutex` são desnecessários (6.3) (C).
- **Persistência local:** JSON por workspace com escrita atômica (write tmp + rename), seguindo o `atomic-file.ts` do Cline (A) e o `JsonFileClaudeAccountRepository` do próprio Bento (A). `better-sqlite3` só faria sentido para busca em histórico grande (C).
- **Observabilidade:** o logger atual; OTel do Claude Code sob demanda (8.2) (C).
- **Parsing de eventos:** manter o `ClaudeStreamParser` próprio, que é testado (`ClaudeStreamParser.spec.ts`). Opcionalmente, importar **apenas os tipos** de `@anthropic-ai/claude-agent-sdk` (`SDKMessage`, `SDKResultMessage`), sem usar o runtime, para tipar o parser (C; `import type` não puxa o código, mas o pacote entra nas dependências).

---

## 10. Proposta arquitetural concreta

### 10.1 Componentes

O diagrama da seção 5.2 é a referência. Os novos módulos sugeridos (C) são:

- `main/features/chat-runs/RunRegistry.ts`
- `main/features/chat-runs/ChatRunService.ts`
- `main/features/chat-runs/runStateMachine.ts`
- `main/features/chat-runs/ConversationRepository.ts`
- `main/features/claude-accounts/infrastructure/ClaudeCliAdapter.ts` (evolução de `ClaudeCliProcess.ts`)
- `renderer/features/chat-ux/store/chatClient.ts` (listener único + rAF)

### 10.2 Fluxo da mensagem

```mermaid
sequenceDiagram
  participant UI as React (hook)
  participant ST as ChatStore (renderer)
  participant IPC as IPC (preload/main)
  participant SVC as ChatRunService
  participant REG as RunRegistry
  participant CLI as claude -p

  UI->>ST: submit(conversationId, prompt, origin)
  ST->>ST: activeRunId? (síncrono) -> cria runId, estado queued
  ST->>IPC: chat:submit {runId, conversationId, prompt, model, effort}
  IPC->>SVC: valida (zod)
  SVC->>REG: start(conversationId, runId)
  alt conversa ocupada
    REG-->>SVC: CONVERSATION_BUSY ou enfileirado
  else livre
    SVC->>SVC: ConversationRecord -> sessionId? (resume) : (novo uuid)
    SVC->>CLI: spawn(detached) args [--session-id|--resume] + stdin=prompt
    SVC-->>IPC: {runId, accepted:true}
  end
  IPC-->>ST: ack (não espera o fim)
  loop stdout stream-json
    CLI-->>REG: linha -> parser -> RunEvent(seq)
    REG-->>IPC: lote a cada ~40ms
    IPC-->>ST: bento:chat:events [...]
    ST->>ST: buffer -> rAF -> aplica e notifica
  end
  CLI-->>REG: result + exit
  REG->>SVC: completed (usage, custo, sessionId)
  SVC->>SVC: persiste ConversationRecord (totais, lastRunAt)
  REG-->>ST: run.state completed
```

### 10.3 Fluxo de cancelamento

```mermaid
sequenceDiagram
  participant UI as React
  participant REG as RunRegistry (main)
  participant CLI as claude (grupo de processos)
  UI->>REG: chat:cancel {runId}
  REG->>REG: estado cancelling, emite run.state
  REG->>CLI: SIGINT (encerra turno limpo)
  alt saiu em <= 4s
    CLI-->>REG: close(code)
  else não saiu
    REG->>CLI: SIGTERM (mata árvore Bash, SessionEnd)
    alt saiu em <= 5s
      CLI-->>REG: close(143)
    else travado
      REG->>CLI: kill(-pgid, SIGKILL)
    end
  end
  REG-->>UI: run.state cancelled (+ texto parcial preservado)
  Note over REG: fechar aba => cancelRunsForConversation<br/>before-quit => shutdown() com teto ~3s
```

### 10.4 Fluxo de retomada de sessão (após reiniciar o app)

```mermaid
sequenceDiagram
  participant UI as React
  participant SVC as ChatRunService
  participant REPO as ConversationRepository
  participant CLI as claude -p --resume
  UI->>SVC: chat:open-conversation(conversationId)
  SVC->>REPO: load(conversationId)
  REPO-->>SVC: {claudeSessionId, accountId, cwd, model, turns visuais}
  SVC-->>UI: histórico visual + métricas
  UI->>SVC: submit(prompt)
  SVC->>CLI: --resume <claudeSessionId> (mesma conta/CLAUDE_CONFIG_DIR)
  alt "No conversation found"
    CLI-->>SVC: erro
    SVC->>CLI: novo --session-id + histórico em texto (fallback atual)
    SVC->>REPO: atualiza claudeSessionId, marca "sessão recriada"
  else ok
    CLI-->>SVC: stream normal
  end
```

### 10.5 Modelo de estados e eventos

- Estados da Run: diagrama de 4.6.
- Eventos: envelope de 4.2.
- Estado da conversa no renderer: `{ turns, activeRunId, queue: PendingPrompt[], claudeSessionId?, model, effort, contextUsage? }` (C).

### 10.6 Estratégia de persistência

- **Main:** `userData/chat/<workspaceHash>/conversations.json`, um índice de `ConversationRecord`, e `userData/chat/<workspaceHash>/<conversationId>.turns.json` com os turnos visuais, sem os deltas. Escrita atômica e com debounce (C).
- **Claude Code:** a transcrição real, sob o `CLAUDE_CONFIG_DIR` da conta (B). O Bento não lê o JSONL (B).
- **Política para aba fechada** (hoje, conversa descartada): manter o registro por X dias, para que a conversa possa ser reaberta, ou apagar. A sessão do Claude expira sozinha em 30 dias (B). Decisão de produto (C).

### 10.7 Tratamento de erros

- Os erros são **estados terminais da Run** com `code` + mensagem amigável + detalhes no log (C).
- Erros de autenticação vêm de `api_retry.error = authentication_failed` ou do `result` e devem levar a "reconectar conta".
- `rate_limit`/`overloaded` aparecem como status "tentando de novo (n/m)" e não como erro.
- Texto parcial é preservado em cancel e falha, com marca visual (equivale ao `aborted: true` do SDK, B).

---

## 11. Evolução incremental

Cada etapa é entregável isoladamente. A ordem prioriza confiabilidade, depois desperdício, depois UX.

### Etapa 0: métricas reais (observabilidade mínima)

- **Problema:** não há base para decidir (custo, TTFT, onde o tempo é gasto).
- **Referências:** `result`/`system/init`/`stream_event.ttft_ms`/`api_retry` (B, [headless](https://code.claude.com/docs/en/headless), [typescript](https://code.claude.com/docs/en/agent-sdk/typescript)).
- **Benefício:** dados para validar as etapas 3 e 5; diagnóstico de lentidão.
- **Complexidade:** baixa. **Risco:** muito baixo (só leitura de campos).
- **Dependências:** nenhuma.
- **Arquivos:** `main/features/claude-accounts/infrastructure/ClaudeStreamParser.ts` (capturar `session_id`, `usage`, `modelUsage`, `total_cost_usd`, `duration_*`, `num_turns`, `api_retry`, `ttft_ms`); `ClaudeExecutionStrategy.ts` (medir spawn e init; devolver métricas junto da resposta); `ClaudeAccountRuntimeService.ts` (log `run.*`); `shared/contracts/chat-ipc.ts` (opcional: `usage` no `SendChatMessageResult` para a UI).

### Etapa 1: Run Registry, cancelamento real e limpeza de órfãos

- **Problema:** achado 1 (sem cancelamento; aba fechada continua gastando) e processos que sobrevivem ao quit.
- **Referências:** sinais no [headless](https://code.claude.com/docs/en/headless) (B); `close()` do SDK (A); ProcessRegistry do opcode (A); `TheiaBackendProcessManager` (A, no Bento).
- **Benefício:** o usuário consegue parar o gasto; sem órfãos.
- **Complexidade:** média. **Risco:** médio (mexe no caminho de execução). Testes unitários com processo falso (`ClaudeCliProcess.spec.ts` já existe).
- **Dependências:** nenhuma.
- **Arquivos:** `ClaudeCliProcess.ts` (`detached`, `AbortSignal`, SIGINT→SIGTERM→SIGKILL, expor `pid`); novo `RunRegistry`; `chat-ux/ipc/BentoChatIpcController.ts` (canal `CANCEL_RUN`); `shared/contracts/chat-ipc.ts`; `preload/index.ts` (`chat.cancelRun`); `renderer/features/chat-ux/hooks/useBentoChatController.ts` (botão parar); `useDropClosedTabChats.ts` (cancelar ao fechar aba); `main/bootstrap/index.ts` + `MainContainer.ts` (`shutdown` assíncrono das Runs no `before-quit`).
- **Validação empírica pendente (D):** com `-p` e entrada texto, confirmar que o SIGINT termina o processo e grava o turno. É um teste com custo de 1 prompt curto, feito pela equipe.

### Etapa 2: uma execução por conversa, `dispatchPrompt` e idempotência

- **Problema:** achado 2.
- **Referências:** fila "queue/steer" do Cline (A); a advertência de transcrição concorrente (B).
- **Benefício:** integridade; pré-requisito do `--resume`.
- **Complexidade:** baixa/média. **Risco:** baixo.
- **Dependências:** etapa 1 (o registro é a autoridade no main).
- **Arquivos:** `useBentoChatController.ts` (`submit` único; `dispatchPrompt` passa por ele); `chatSessionStore.ts` (`activeRunId`, `queue`); `RunRegistry` (`CONVERSATION_BUSY`, dedup por `runId`); `renderer/features/task-tabs/components/ProjectIdeShellPage.tsx` linha 272 (o call site do dispatch não muda de assinatura).

### Etapa 3: prompt por stdin + sessões (`--session-id`/`--resume`) + persistência de conversa

- **Problema:** achados 3 e 6 (reenvio e perda de contexto) e o bug latente E2BIG (3.6).
- **Referências:** [sessions](https://code.claude.com/docs/en/sessions), [prompt-caching](https://code.claude.com/docs/en/prompt-caching) (B); opcode `resume_claude_code` (A).
- **Benefício:** contexto completo, cache melhor, menos releitura; retomada após reiniciar.
- **Complexidade:** média. **Risco:** médio (comportamento do Claude muda: agora ele "lembra" das ferramentas). Mitigação: flag de configuração para ligar/desligar e fallback automático.
- **Dependências:** etapas 0 (medir antes/depois) e 2 (trava).
- **Arquivos:** `ClaudeExecutionStrategy.ts` (`buildEnrichedPrompt` só no fallback; args de sessão; `--append-system-prompt`); `ClaudeCliProcess.ts` (stdin `pipe`); novo `ConversationRepository`; `BentoChatIpcController.ts` (`conversationId`); `chat-ipc.ts`; `chatTypes.ts` (`buildChatHistory` vira fallback).

### Etapa 4: streaming incremental de texto com `seq` e snapshot

- **Problema:** achado 4 (resposta só no fim).
- **Referências:** `text_delta` (B); UI Message Stream (B); `log?follow` do OpenCode (B); ACP `agent_message_chunk` (B).
- **Benefício:** UX e percepção de velocidade; reanexação após reload.
- **Complexidade:** média. **Risco:** baixo/médio (desempenho do renderer; mitigado com lote + rAF).
- **Dependências:** etapa 1 (a Run no main guarda o snapshot).
- **Arquivos:** `ClaudeStreamParser.ts` (`text.delta`); `RunRegistry` (log/snapshot, lote); `chat-ipc.ts` (canal `EVENTS`, `GET_RUN_SNAPSHOT`); `preload/index.ts`; `renderer/features/chat-ux/hooks/useChatActivityStream.ts` (vira `chatClient` global, registrado uma vez); `chatSessionStore.ts` (seletores por aba); `ChatTurn` com `streamingText`.

### Etapa 5: contexto real, `/compact` real e modelo persistido

- **Problema:** achados 5 e 8.
- **Referências:** `modelUsage.contextWindow` (B, `sdk.d.ts`); [context-window](https://code.claude.com/docs/en/context-window) (B); o cache por modelo (B).
- **Benefício:** um indicador honesto; compactação que de fato reduz o contexto; modelo estável.
- **Complexidade:** baixa/média. **Risco:** baixo.
- **Dependências:** etapas 0 e 3.
- **Arquivos:** `useBentoChatController.ts` (`contextUsagePercent` a partir do `usage`, `compactContext` envia `/compact` na sessão); `renderer/features/claude-accounts/hooks/useClaudeAccountsController.ts` (modelo em store externo/persistido); `ConversationRecord.model`.
- **Validação (D):** confirmar que `/compact` funciona em `claude -p --resume <id> "/compact"`.

### Etapa 6: redução de carga inicial e decisão sobre processo persistente

- **Problema:** custo e latência de inicialização por mensagem (achado 6, parte residual).
- **Referências:** `--strict-mcp-config`, `--setting-sources`, `--exclude-dynamic-system-prompt-sections`, `--max-budget-usd` (B, help local); streaming input do SDK (B); `claude-agent-acp` (A).
- **Benefício:** menor TTFT; menos tokens de startup (medidos pelo `system/init` e pelo `result`).
- **Complexidade:** baixa para as flags; alta para o processo persistente. **Risco:** médio/alto para o persistente (fila, steering, interrupção, RAM).
- **Dependências:** etapas 0-5; esclarecer termos do SDK (9.1).
- **Arquivos:** `ClaudeExecutionStrategy.ts` (flags configuráveis por workspace); novo adapter `ClaudeSdkRunner` atrás do mesmo port, se aprovado.

```mermaid
flowchart LR
  E0[0 Métricas reais] --> E3
  E1[1 Run Registry + cancel + órfãos] --> E2[2 Uma run por conversa + dispatch]
  E2 --> E3[3 stdin + --session-id/--resume + persistência]
  E1 --> E4[4 Streaming de texto + seq + snapshot]
  E3 --> E5[5 Contexto real, /compact, modelo persistido]
  E0 --> E5
  E5 --> E6[6 Flags de carga + decisão persistente/SDK]
  E4 --> E6
```

---

## 12. Tabela-resumo das recomendações principais (mecanismo, referência, classificação)

1. **Cancelar com SIGINT → SIGTERM → SIGKILL de grupo.**
   - Mecanismo: o SIGINT encerra o turno e grava o resultado; o SIGTERM garante que não haja nova requisição e mata a árvore Bash; o SIGKILL de grupo limpa o resto.
   - Referência: [headless "Stop a run with SIGTERM"](https://code.claude.com/docs/en/headless) (B); `close()` do SDK 0.3.337 (A); `TheiaBackendProcessManager.ts` (A).
   - Desvantagem: o tempo exato do SIGINT em `-p` precisa de validação (D).
2. **Run Registry no main.**
   - Mecanismo: um dono único do ciclo de vida, desacoplado do React e do `invoke`.
   - Referência: opcode `process/registry.rs` (A); OpenCode `prompt` assíncrono + `interrupt` (B).
   - Desvantagem: mais um módulo. Classificação: C.
3. **Uma Run ativa por conversa, autoritativa no main, com fila opcional.**
   - Referência: aviso de transcrição concorrente em [sessions](https://code.claude.com/docs/en/sessions) (B); Cline `pending-prompt-service.ts` (A).
   - Classificação: C.
4. **`--session-id` + `--resume` + prompt por stdin.**
   - Mecanismo: contexto completo com prefixo estável e cacheado (1 h na assinatura), sem reenvio de texto e sem limite de argumento.
   - Referência: [sessions](https://code.claude.com/docs/en/sessions), [prompt-caching](https://code.claude.com/docs/en/prompt-caching), [headless](https://code.claude.com/docs/en/headless) (B); opcode (A).
   - Desvantagem: conversa presa à conta/config dir; cache frio após 1 h. O ganho líquido precisa de medição (D).
5. **Streaming com `seq`, lote no main e rAF no renderer.**
   - Referência: `text_delta` (B); AI SDK (B); ACP (B); OpenCode replay (B).
   - Classificação: C.
6. **Métricas pelo `result`/`modelUsage`, não pelo `usage`.**
   - Referência: [cost-tracking](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (B).
   - Classificação: B/C.
7. **Agent SDK: adiar e isolar atrás de um port.**
   - Referência: [overview](https://code.claude.com/docs/en/agent-sdk/overview) (B, nota de termos); `claude-agent-acp` e `claudecodeui` (A).
   - Classificação: C/D.
8. **Não usar `--bare` com OAuth; avaliar `--strict-mcp-config`/`--setting-sources` com medição.**
   - Referência: `claude --help` 2.1.340 (B).
   - Classificação: B/C.

---

## 13. Respostas às perguntas finais

- **A arquitetura atual é adequada ou limitada por decisões estruturais?** É adequada na organização de módulos e limitada por três decisões estruturais:
  - a execução presa a `invoke` + hook, sem entidade Run no main;
  - um processo por mensagem sem sessão, com o histórico em texto no argumento;
  - a regra de concorrência só na UI.

  Todas são corrigíveis de forma incremental.
- **Quais projetos implementam melhor?**
  - Processo persistente, cancelamento e sessão: `claude-agent-acp` (Zed/ACP), com protocolo de cancelamento bem especificado.
  - Desacoplar envio e acompanhamento com replay: OpenCode.
  - Ciclo de vida explícito de turno e item: Codex app-server.
  - Wrapper simples por processo com resume e registro: opcode.
  - Fila por sessão: Cline.
- **Quais padrões fazem sentido?** Registro de processos, máquina de estados por execução (função pura), CQRS leve (comandos ≠ streams), eventos internos tipados, Repository para conversas, ports/adapters para trocar CLI por SDK. Não fazem sentido agora: XState, atores, container de DI, OTel no app, DDD formal.
- **Quais bibliotecas agregam?** Nenhuma obrigatória agora. O nativo do Node/Electron + zod basta. O Agent SDK é o candidato sério para o futuro (processo persistente), condicionado aos termos. Os tipos do SDK podem ajudar a tipar o parser.
- **Como gerir processos, sessões, contexto e streaming?**
  - Processos: registro no main com grupo de processos e cancelamento escalonado.
  - Sessões: `--session-id`/`--resume` vinculados à conversa e à conta.
  - Contexto: delegado ao Claude Code e medido pelo `usage`/`modelUsage`.
  - Streaming: `text_delta` → `RunEvent` com `seq`, em lote, com snapshot/replay.
- **Como evitar consumo desnecessário?** Cancelamento real e cancelamento ao fechar a aba; nada de execuções concorrentes; `--resume` em vez de histórico em texto (cache + menos releituras); modelo estável; MCP/settings mínimos medidos; `--max-budget-usd` como rede de segurança; visibilidade do custo de subagentes.
- **Como garantir consistência?** O main como autoridade (uma Run por conversa, dedup por `runId`), o renderer como projeção alimentada por eventos numerados com snapshot, e a persistência do vínculo conversa ↔ `session_id`.
- **Qual a arquitetura de referência ideal?** A da seção 10: o renderer como view-model fino sobre um store de eventos, IPC com comandos e stream separados, e no main o `ChatRunService` + `RunRegistry` + `ConversationRepository` + `ClaudeRunner` (adapter CLI agora, SDK opcional depois).
- **Qual o caminho mais seguro?** Etapas 0 → 1 → 2 → 3 → 4 → 5 → 6 (seção 11). As etapas 0, 1 e 2 já eliminam os riscos de gasto e integridade sem mudar o comportamento do Claude.

---

## 14. Hipóteses (D) e o que falta para validar

1. **SIGINT em `claude -p` com entrada texto** encerra o processo após gravar o turno, e em quanto tempo. *Validar:* 1 prompt curto + `kill -INT`, observando o `result` e o código de saída.
2. **`/compact` funciona via `claude -p --resume <id> "/compact"`.** *Validar:* 1 teste numa sessão descartável.
3. **Ganho líquido do `--resume`** em tokens e custo vs o histórico em texto. *Validar:* etapa 0 + A/B em conversas reais (`cacheReadInputTokens`, `num_turns`, `total_cost_usd`).
4. **Comportamento de `--resume` com `CLAUDE_CONFIG_DIR` de outra conta** (erro esperado `No conversation found`). *Validar:* teste local.
5. **RSS de um `claude` ocioso** (para a decisão do processo persistente). *Validar:* `ps -o rss` com stream-json ocioso.
6. **Termos de uso do Agent SDK com login de assinatura** numa ferramenta interna/pessoal. *Validar:* com a Anthropic ou o jurídico; não decidir por inferência.
7. **Limite `E2BIG`** com prompts grandes no `-p`. *Validar:* spawn de um `echo` com argumento de 200 KB (sem chamar o Claude).
8. **Causa do erro React #311** no renderer. *Validar:* build de dev, `npm ls react`, reprodução com StrictMode desligado e ligado.
9. **O exporter OTel `console` do Claude Code escreve no stdout** e poluiria o `stream-json`. *Validar:* rodar com o exporter `console` num comando que não chama o modelo, se existir, ou evitar.
10. **Empacotamento ESM do SDK no main do Electron 35 via electron-vite.** *Validar:* spike de build.
11. **Gemini CLI/Goose falam ACP**, e detalhes internos do VS Code/Continue/Aider/OpenHands, que não foram lidos em código nesta pesquisa.

---

## 15. Links principais

- Claude Code headless/print: https://code.claude.com/docs/en/headless
- Sessões (armazenamento, resume, concorrência): https://code.claude.com/docs/en/sessions
- Prompt caching (TTL, escopo, invalidação, resume): https://code.claude.com/docs/en/prompt-caching
- Custos: https://code.claude.com/docs/en/costs
- Janela de contexto e compactação: https://code.claude.com/docs/en/context-window
- Monitoramento/OTel: https://code.claude.com/docs/en/monitoring-usage
- Agent SDK overview (inclui a nota de login de terceiros): https://code.claude.com/docs/en/agent-sdk/overview
- Agent SDK TypeScript reference: https://code.claude.com/docs/en/agent-sdk/typescript
- Agent SDK streaming input e interrupt: https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode
- Agent SDK cost tracking: https://code.claude.com/docs/en/agent-sdk/cost-tracking
- ACP prompt turn e cancelamento: https://agentclientprotocol.com/protocol/prompt-turn
- claude-agent-acp: https://github.com/agentclientprotocol/claude-agent-acp (`src/v1/acp-agent.ts`)
- opcode: https://github.com/winfunc/opcode (`src-tauri/src/commands/claude.rs`, `src-tauri/src/process/registry.rs`)
- claudecodeui: https://github.com/siteboon/claudecodeui (`server/modules/providers/list/claude/claude-runtime.provider.ts`)
- Cline (fila por sessão): https://github.com/cline/cline/blob/main/sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts
- OpenCode server: https://opencode.ai/docs/server/ e https://github.com/anomalyco/opencode
- Codex app-server: https://developers.openai.com/codex/app-server
- Vercel AI SDK stream protocol: https://ai-sdk.dev/docs/ai-sdk-ui/stream-protocol e useChat: https://ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat
- Electron MessagePorts: https://www.electronjs.org/docs/latest/tutorial/message-ports
- React erro #311: https://es.react.dev/errors/311
