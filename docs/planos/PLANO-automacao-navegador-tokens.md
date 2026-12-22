# Plano: navegador mais barato e confiável para a IA (script + IA)

Data: 21/12/2026. Base: a pesquisa "Scripts e IA para economizar tokens" (`reports/`), o relato de um agente de QA usando o bento-browser num app Angular e o código atual do Bento (v0.1.24).

## A ideia em uma frase

A IA explora e decide; o Bento transforma o que dá certo em código que roda sem IA, e devolve à IA só o que ela precisa para decidir (o motivo da falha, não a página inteira).

## O que a evidência pede

- **O modelo sair do laço** é o que mais economiza: o ActionEngine ficou 8 vezes mais barato que Claude Code + Playwright MCP, com mais acerto (preprint); cache de planos cortou 50% do custo (NeurIPS 2025). Cache de prompt sozinho rende bem menos.
- **Mais de 95% do custo de um agente web é entrada** (o que a página manda), não o que a IA escreve.
- **O "ok" sem verificação mente:** a página pode mudar sem erro no DOM; replay sem asserção diz "ok" mesmo caindo numa tela de erro.
- **Mais de 73% das quebras de testes gravados vêm do seletor** (ICST 2016); esperas mal feitas são a segunda causa.
- **Repetir com o agente não é confiável:** no τ-bench, 61% de acerto numa tentativa cai para 25% quando precisa acertar 8 de 8.
- **Poucas ferramentas boas valem mais que muitas geradas:** ferramentas criadas pela IA às vezes pioram o resultado e aumentam os tokens ("The Tool Illusion", COLM 2026). Só APIs feitas por humanos ajudaram sempre.
- **A economia depende de repetir:** uma compilação se paga em 2 a 16 usos; fluxo que roda uma vez não compensa ser salvo.

## Diagnóstico do nosso ambiente

Verificado no código e no `@playwright/mcp` 0.0.86 que o Bento usa:

- O bento-browser sobe só com `--caps devtools` (gravação). **Ficam desligados grupos que já resolvem pedidos do relato:**
  - `testing`: `browser_verify_text_visible`, `browser_verify_element_visible`, `browser_verify_list_visible`, `browser_verify_value` (asserções que devolvem passou/falhou) e `browser_generate_locator` (gera localizador estável).
  - `storage`: `browser_storage_state` / `browser_set_storage_state` (salvar e restaurar sessão: base dos perfis de login), cookies e localStorage.
  - `network`: `browser_route` (simular resposta), `browser_network_state_set` (offline). **Não será ligado** (decisão: nada de API simulada; tudo real e local).
- Já existem e o agente não sabia usar bem: `browser_network_request` com `part: "response-body"` (corpo da resposta), `browser_console_messages` com `level`, `browser_wait_for`, `browser_find`, `browser_highlight`/`browser_annotate`.
- `browser_click` não tem opção de clique por DOM nem de `force`; na falha devolve só o erro do Playwright (por isso o "waiting for element to be stable" sem explicação).
- `browser_stop_video` não devolve nada (sem duração, tamanho ou resolução). O `browser_start_video` não confere o viewport da aba.
- Os fluxos salvos (`save_flow`/`run_saved_flow`) gravam valores literais (inclusive senha), não têm asserção final e o reparo depende da IA reescrever o arquivo.
- Não há ffmpeg no sistema; o Bento usa o ffmpeg mínimo do Playwright, que não tem filtros (por isso não dá para cortar ou acelerar vídeo hoje).
- O Bento já mede o tamanho de cada resposta do navegador (`browser-usage.json`) e conta as ferramentas do bento-ide (`tool-usage.json`).

## Problemas do relato e solução para cada um

### 1. Clique que não chega ao Angular (o mais caro)
- Causa provável: página sempre animando (Playwright espera "estável") ou camada invisível por cima do botão. O agente gastou várias chamadas adivinhando.
- Solução (bento-ide, composta): `click_smart(ref | seletor)`.
  1. Tenta o clique normal com timeout curto.
  2. Se falhar, diagnostica no mesmo passo e devolve o motivo: qual elemento está no ponto (`elementFromPoint`), se é o alvo ou algo por cima, se há animação/transição ativa, se está fora da tela ou desabilitado.
  3. Aplica o contorno adequado e diz qual usou: rolar até o elemento, esperar a animação, ou clique por DOM (`element.click()`), que é seguro e não precisa de JavaScript livre.
- Ganho: uma chamada em vez de 4 a 8 tentativas, e o motivo fica registrado no fluxo salvo.

### 2. Gravação de vídeo sem rede de segurança
- `start_recording` (bento-ide): lê `innerWidth`/`innerHeight` da aba ativa, ajusta o tamanho do vídeo a isso (ou avisa) e só então manda gravar.
- `finish_recording` passa a validar o vídeo antes do GIF: duração, resolução real, número de quadros, tamanho do arquivo. Vídeo vazio (1 s, 1,6 KB) ou fora do tamanho volta como aviso claro, não como sucesso.
- Edição simples (cortar, acelerar trecho, juntar capítulos) exige um ffmpeg completo: **decisão sua** (ver abaixo).

### 3. Ver a causa, não só o sintoma
- Ligar o que já existe e ensinar a usar: `browser_network_request` com `part: "response-body"` e `browser_console_messages` com `level: "error"`.
- `inspect_request(caminho)` (bento-ide, composta): acha a última requisição cujo caminho bate, devolve status, tempo e o corpo JSON já filtrado por um caminho de campo (ex.: `available_actions`), com erro destacado. Uma chamada em vez de listar todas e abrir uma por uma.
- Console: marcar o que é do app e o que foi sondagem da IA (requisições feitas por `evaluate`/`navigate` da própria IA).
- "Estado do app" legível (`app_state`): rota atual, título, papel do usuário logado (nunca o token), e para Angular os sinais/estado expostos em modo dev. Começar genérico (rota, título, `localStorage` de papel) e deixar o específico de framework para depois.

### 4. Login e papéis
- Ligar o grupo `storage` e criar perfis de sessão nomeados no Bento: `save_session("qa.autora")` grava o `storage_state` em `.bento/sessoes/` (0600, fora do git); `use_session("qa.gestao")` troca de papel numa chamada.
- Para criar a sessão a primeira vez: um fluxo salvo de login com parâmetros (ver fase 2), sem senha em texto.
- Ganho: de ~6 passos por troca de papel para 1.

### 5. Asserções e evidência
- Ligar o grupo `testing` (`browser_verify_*`) e orientar a IA a usar em vez de `evaluate`.
- `save_flow` passa a aceitar asserções finais ("esperados": URL, texto visível, valor de campo), gravadas como passos `expect` no fluxo.
- Print de elemento com realce e legenda: `evidence_shot(alvo, legenda)` usando `browser_highlight` + screenshot recortado, salvo em `.bento/gravacoes`.
- Diff visual entre duas capturas: depois, junto com a decisão do ffmpeg/imagem.

### 6. Estabilidade
- `browser_health` (bento-ide): o navegador da aba responde? há vídeo gravando? quantas abas/páginas? qual a URL atual?
- "Reset da aba que preserva o login": salva o `storage_state`, reinicia o Chromium da aba e restaura. Uma chamada.
- O gravador travando: investigar com o `browser_health` e o registro de ferramentas (`browser-usage.json`).

### 7. Segurança e clareza das ferramentas
- Na orientação e na tela Ferramentas: marcar `browser_run_code_unsafe` e `browser_evaluate` como "executa código livre; pede aprovação". As compostas acima cobrem o que o agente costumava fazer com eles (esperar, rolar, ler texto, clicar por DOM).

## Fluxos salvos: os quatro próximos passos (da pesquisa)

1. **Verificar o resultado:** asserções finais no `save_flow` (fase 1). Sugerir as asserções a partir do que a IA leu na exploração.
2. **Parametrizar:** `save_flow` marca campos como variáveis (`{{email}}`, `{{senha}}`); `run_saved_flow` recebe `params`. Senha nunca no arquivo: vem de `.bento/segredos.env` (0600) ou do pedido.
3. **Fechar o reparo:** `repair_flow_step(nome)`: roda até o passo que falhou, deixa a IA refazer só aquele passo no navegador vivo, troca o código daquele passo no arquivo e roda o resto sem IA. Guarda quantas vezes cada fluxo quebrou e foi consertado (dado que nenhum estudo publicou).
4. **Localizadores estáveis:** ao salvar, avisar quando o passo usa CSS frágil ou `nth`, e sugerir o de `browser_generate_locator` (role, nome acessível, `data-testid`). Trocar esperas fixas por `waitFor` explícito.

## Automação de tarefas repetitivas (hook ou script, sem IA decidir)

- Validar vídeo ao parar a gravação (hook no `browser_stop_video`).
- Registrar automaticamente, por fluxo, tokens da exploração × execuções sem IA (a "economia real" honesta, sem prometer 99%).
- Detectar padrões caros no `browser-usage.json` (ex.: `browser_snapshot` grande repetido, cliques com timeout) e propor ferramenta composta com base em dado, não em palpite.
- Limpeza de `.bento/gravacoes` e `.bento/fluxos` antigos.

## Fases e prioridade

**Fase 1, feita (v0.1.25):** grupos `testing` e `storage` ligados (`network` nunca), asserções finais no `save_flow`, orientação e catálogo com a marca "código livre".

**Fase 2, feita (v0.1.26):** `click_smart`, `save_session`/`use_session` com renovação automática, fluxos com `params` e segredos fora do arquivo, `prepare_recording`, `check_video` e `finish_recording` que recusa vídeo vazio.

**Fase 2.5, melhorias rápidas do changelog do Claude Code** (`docs/planos/ANALISE-changelog-claude-code.md`), todas 100% script:
- Metadados nas ferramentas do bento-ide: `readOnlyHint`/`idempotentHint` (paralelo e repetição segura) e `anthropic/alwaysLoad` nas mais usadas; orientação deixa de mandar carregar tudo.
- Regras por parâmetro no `--disallowedTools` cortando as variantes caras do bento-browser (print de página inteira, lista de requisições estáticas, `file:`), validadas com o Claude real antes (R55).
- Versão mínima do Claude Code 2.1.353, com aviso, por causa das correções do `browser_wait_for` e da reconexão do MCP.

**Fase 3, verificador por momento + skills que usam os scripts:**
- Script (zero token, disparado pelo hook do bento-browser conforme o tipo do passo, e também no replay dos fluxos):
  - envio de formulário: o clique teve efeito, requisição e status, erro de console novo, campos inválidos com a mensagem, tela coerente com a resposta ("API 500 mas tela disse salvo");
  - papel e permissão: papel lido do estado do app (sem token), ações visíveis, respostas 401/403;
  - carregamento de tela: página assentou, 4xx/5xx, exceções, imagens quebradas, requisições lentas;
  - modal/menu: o que ficou por cima depois de fechar, foco, sobreposição.
  Só fala quando acha problema (uma linha); relatório de evidências no fim da sessão.
- Skills (método e julgamento, carregadas só quando alguém testa), num plugin do Bento por `--plugin-dir`, chamando as ferramentas acima:
  - QA de formulário (o que testar, o que é sucesso no projeto, se é bug);
  - matriz de permissões (papéis, o que cada um deveria ver e fazer);
  - plano de teste (os 6 passos que hoje ficam sempre no prompt);
  - relatório de QA (evidência com print, passo e motivo).
- Plano B (R55): se a organização bloquear `--plugin-dir`, as ferramentas continuam, a orientação mínima volta ao prompt e o Bento avisa que as skills não carregaram.
- Também nesta fase: `repair_flow_step` com registro de quebras por fluxo, aviso de localizador frágil ao salvar, `browser_health` e reset de aba preservando login, painel de economia por fluxo.

**Fase 4, com as decisões já tomadas:**
- ffmpeg completo embutido: validação de vídeo completa, cortar, acelerar trecho, juntar capítulos e diff visual.
- Exportar fluxo como teste Playwright (`.spec.ts`), opcional: chave em Ferramentas e botão por fluxo.
- Fluxos no git: fica para depois de ver como a exportação se comporta.

## Decisões tomadas (21/12/2026)

1. **ffmpeg completo embutido no Bento.** Habilita cortar, acelerar trecho, juntar capítulos, validar vídeo (duração, resolução, quadros) e diff visual entre prints.
2. **Exportar fluxo como teste Playwright: sim, opcional e visual.** Uma chave em Ferramentas ("Exportar fluxos como teste Playwright", desligada por padrão) e um botão por fluxo. A exportação é conversão de arquivo, 100% script: **zero token** para gerar e zero para rodar. Token só aparece se um teste quebrar e a IA for chamada para consertar, e isso só acontece quando alguém pede.
3. **Nada de API simulada.** O grupo `network` do Playwright fica desligado; testes e fluxos usam o backend real e local. Se um dia algo precisar de dado preparado, é seed real no banco local, avaliado caso a caso.
4. **Login: sessão primeiro, segredo local como reserva.** O perfil guarda a sessão (`storage_state`: cookies e localStorage) em `.bento/sessoes/<perfil>.json`. Quando a sessão expira, o Bento refaz o login sozinho com o fluxo de login salvo e as credenciais de `.bento/segredos.env`. Os dois ficam com permissão 0600, dentro do `.bento` (ignorado pelo git), e nunca vão para log, IPC nem resposta da IA: o fluxo recebe a senha como variável, e a IA vê só `<segredo:SENHA_QA_AUTORA>`.
5. **Regra geral: script em tudo que for possível.** A IA entra só onde há decisão (explorar algo novo, escolher o que testar, consertar o que quebrou).

## O que é 100% script e o que ainda precisa da IA

**100% script, automático (hook ou ação do Bento, zero token):**
- Validar o vídeo quando a gravação para (duração, resolução, quadros, arquivo vazio) e avisar na hora.
- Ajustar o tamanho da gravação ao tamanho real da aba antes de gravar.
- Medir o tamanho de cada resposta do navegador e as ferramentas usadas (já existe).
- Capturar o código de cada passo para os fluxos (já existe).
- Contar, por fluxo, tokens da exploração × execuções sem IA (economia real).
- Renovar a sessão de um perfil quando expira (login pelo fluxo salvo + segredos).
- Limpar gravações e fluxos antigos.
- Exportar fluxo como teste Playwright (quando a chave estiver ligada).
- Avisar seletor frágil (`nth`, CSS por classe) ao salvar um fluxo.

**Script disparado pela IA numa chamada (a IA só escolhe; o trabalho é código, custa poucos tokens):**
- `run_saved_flow` com `params` e asserções finais.
- `use_session` / `save_session` (troca de papel numa chamada).
- `click_smart` (diagnóstico do clique e contorno).
- `inspect_request` (corpo da resposta filtrado por caminho), `app_state`, `browser_health`, reset de aba preservando login.
- `evidence_shot` (print do elemento com realce e legenda).
- Edição de vídeo: cortar, acelerar trecho, juntar capítulos.
- Diff visual entre dois prints.

**Ainda precisa da IA (decisão de verdade):**
- Explorar uma tela ou fluxo pela primeira vez.
- Escolher o que testar e quais asserções fazem sentido (o Bento sugere a partir do que foi lido).
- Consertar um passo quebrado (`repair_flow_step`: só aquele passo; o resto continua script).
- Interpretar um resultado ambíguo (ex.: a tela mudou de significado sem erro).

**Meta:** cada fluxo de QA repetido custa token só na primeira vez e quando quebra. O resto é script.

## Riscos e como medir

- Ligar mais grupos aumenta o custo fixo das definições de ferramentas; o Claude Code já carrega sob demanda (tool search), mas vale medir antes e depois com o `browser-usage.json`.
- Clique por DOM pode "funcionar" onde um usuário real não conseguiria (camada por cima). Por isso o `click_smart` sempre devolve o motivo, e asserção de QA deve preferir o clique real.
- Repetição sem IA em páginas que mudam de significado sem mudar o DOM: as asserções finais são a defesa.
- Métricas de sucesso: chamadas por tarefa de QA, tamanho médio das respostas do navegador, taxa de "ok" que falha na asserção, quebras por fluxo por semana.
