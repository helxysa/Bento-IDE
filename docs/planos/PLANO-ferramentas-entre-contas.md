# Plugins, skills e MCPs em todas as abas, contas e worktrees

Status: implementado (R81).

## Problema

Cada conta do Bento é um `CLAUDE_CONFIG_DIR` próprio (`ClaudeTerminalLauncher.sessionEnvironment`). Plugins, skills de usuário e MCPs instalados na `~/.claude` e no `~/.claude.json` não chegam nas contas. Nas worktrees também se perde o que é por caminho: plugin com escopo de projeto, MCP local e `.claude/skills` fora do git.

## Verificado (Claude Code 2.1.358, pasta de config isolada)

- Copiar `installed_plugins.json` e `known_marketplaces.json` para a pasta da conta e ligar `enabledPlugins` no `settings.json` dela faz o plugin aparecer ligado.
- `enabledPlugins` por `--settings` com `CLAUDE_CODE_PLUGIN_CACHE_DIR` compartilhado também funciona, mas exige reabrir o processo.
- A conta vazia não enxerga nenhum MCP do usuário nem local.
- `.claude/skills` deste repo está em `.git/info/exclude`, então não vem junto na worktree.

## Não verificado

- Se um Claude já aberto pega plugin novo com `/reload-plugins` e skill nova sem reabrir.
- Se o CLI reescreve o registro copiado na conta (ao atualizar ou instalar plugin).

## Desenho

1. Origem: o que já existe na `~/.claude` e no `~/.claude.json`, mais uma escolha por projeto guardada pelo Bento. O projeto é o repositório principal, igual à memória compartilhada: vale para todas as abas, worktrees e contas.
2. Projeção: o Bento aplica a origem em cada conta. Plugins: mescla o registro e `enabledPlugins`. Skills: link por skill (a pasta `synced` é da conta). MCPs: entram no `--mcp-config` que a aba já recebe, sem escrever no `.claude.json` da conta. Skills do projeto fora do git: link na worktree.
3. Quando aplica: ao abrir o Bento, ao mudar a origem, ao adicionar conta, ao criar worktree e ao abrir aba. Nada de remover e adicionar o workspace.
4. Abas já abertas: plugins e skills recarregam na sessão (a confirmar). MCP exige reabrir o processo: o Bento reabre a mesma conversa (`--resume`) quando a aba estiver parada; aba trabalhando espera terminar.
5. Configuração: no painel "Extensões", por projeto, ligar e desligar cada plugin, skill e MCP, com o padrão "herdar do global".
6. Falha aparece: item que não aplicou é listado com o motivo; o Claude abre mesmo assim.

## Limites

- Login continua isolado por conta. MCP com OAuth pede login uma vez em cada conta.
- MCP com token em variável leva o token junto para as abas do projeto.

## Decisões

1. Cada projeto herda tudo; dá para desligar item por item.
2. Aba parada reabre sozinha.
