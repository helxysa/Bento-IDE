# Memória do Claude CLI compartilhada por projeto

## 1. Entender
Toda aba, worktree e conta do mesmo projeto deve enxergar e gravar na mesma memória do Claude. Escolha padrão (registrada): compartilhar por projeto, entre worktrees E entre contas.

## 2. Investigar
- "memory.md mais forte": não existe no código, nos docs nem nos planos. O mais próximo é a ideia em `docs/ideia-harness-modelo-menor.md:28-30` (item 4, "Memória e regras do projeto"), só ideia.
- Arquivos fixos entre worktrees: `SharedPathsLinker.ts:10` (`AUTOMATIC_CLAUDE_PATHS = ['.claude/skills', '.claude/commands']`), criados como link simbólico (`SharedPathsLinker.ts:24`), chamados por `GitCliWorktreeAdapter.ts:86-90`. Servem para arquivos dentro do repo.
- Como o Claude Code 2.1.341 escolhe a pasta: `<config>/projects/<projeto>/memory/`, e "o `<projeto>` vem do repositório git, então todas as worktrees do mesmo repo dividem uma pasta" (docs oficiais, memory > Storage location). A setting `autoMemoryDirectory` (caminho absoluto ou `~/`) muda a pasta e é lida de qualquer escopo, inclusive `--settings`.
- Contas: o Bento aponta `CLAUDE_CONFIG_DIR` para a pasta da conta (`ClaudeTerminalLauncher.ts:161-170`); cada conta tem o próprio `projects/`.
- No disco: nenhuma worktree do boss2-0 tem pasta de memória própria; a do repo existe na conta msb (4 itens), vazia na "pessoal minha" e com ~100 arquivos no `~/.claude`.

## 3. Causa-raiz
A memória não está dividida por worktree (o Claude já junta por repo), está dividida por conta: cada `CLAUDE_CONFIG_DIR` tem a sua `projects/<repo>/memory`. Trocar de conta = outra memória.

## 4. Estratégias
- (a) link simbólico da pasta `memory` de cada conta para uma pasta comum: frágil. O Edit/Write do Claude recusa gravar através de link e o binário tem o aviso "personal memory save crosses a link that could not be checked". Descartada.
- (b) setting oficial `autoMemoryDirectory` via `--settings` no comando que o Bento já monta: sem tocar `~/.claude*` (R19), funciona igual para toda conta e worktree. Escolhida.
- (c) memória própria do Bento (MCP/arquivo injetado): duplica o que o Claude já faz e não pega o `/memory` nativo. Descartada.
- `CLAUDE_CODE_PROJECT_DIR_NAME` juntaria todos os projetos da conta: vazaria. Descartada.

## 5. Desenho
- Pasta: `<config do Bento>/claude-memory/<raiz do repo codificada>` (`BENTO_CLAUDE_MEMORY_DIR` troca a base; `MainContainer.ts:84`).
- `SharedProjectMemory.prepare(pasta da aba)` (`SharedProjectMemory.ts:145-150`): resolve a raiz (worktree → repo pelo `.git`), cria a pasta 0700, migra e devolve o caminho.
- Launcher: `memoryDirectory()` (`ClaudeTerminalLauncher.ts:94`) e `--settings {"autoMemoryDirectory"}` (`ClaudeTerminalLauncher.ts:146-152`). Se algo falhar, segue sem a flag (memória padrão da conta).
- Origens: cada conta do Bento com pasta + `~/.claude`/`$CLAUDE_CONFIG_DIR` (`buildClaudeTerminal.ts:94`).

## 6. Migração (segura e idempotente)
- Origens só são lidas; nenhuma pasta do Claude é apagada ou alterada.
- Arquivo igual: pula. Diferente: grava como `nome.<conta>.md` e acrescenta linha no `MEMORY.md`. `MEMORY.md`: une sem repetir linha.
- Cada origem uma vez (`.bento-memory-migrations.json`, `SharedProjectMemory.ts:121-136`): o que o Claude apagar depois não volta.
- Concorrência: `prepare` enfileirado por pasta destino.

## 7. Testes
- `SharedProjectMemory.spec.ts` (5): raiz e worktree A/B na mesma pasta; outro projeto em outra, sem vazar; união sem sobrescrever + idempotência + origem intacta; apagado não volta; chamadas simultâneas sem duplicar.
- `ClaudeTerminalLauncher.spec.ts` (+2): flag `--settings` presente com pasta; ausente quando falha.
- Ensaio em cópia da memória real (msb + pessoal + `~/.claude`) num diretório temporário: worktree e raiz deram a mesma pasta, 100 linhas no `MEMORY.md` sem duplicata, 0700/0600, segunda rodada sem mudança.
- Worktree nova nasce ligada: não precisa de link, a pasta é calculada pela raiz a cada abertura do CLI.

## 8. Fora / não verificado
- Não verificado ao vivo: o `claude` aceitando o `autoMemoryDirectory` vindo do `--settings` numa sessão real (sem abrir janela).
- Chat do Bento (`claude -p`, `ClaudeExecutionStrategy.ts:128-141`) e `claude` fora do Bento continuam com a memória da conta.
- A partir daqui a memória do Bento diverge do `~/.claude` usado fora dele.
- Sessões já abertas só pegam a flag ao reiniciar (↺).
