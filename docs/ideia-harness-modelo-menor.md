# Ideia: harness estruturado para modelos menores no Bento

Status: ideia (não planejada, não iniciada). Registrada em 2026-12-09.

## Ideia

Permitir que o Bento use um modelo menor (mais barato e rápido, por exemplo Haiku ou um modelo local/aberto) e compensar a limitação dele com um harness bem estruturado ao redor. O modelo faz menos "pensando sozinho" e o sistema faz mais: recupera o contexto certo, quebra a tarefa, executa ferramentas e confere o resultado.

O objetivo é que o modelo menor fique menos "burro" não por ser maior, mas por receber contexto curado, tarefas pequenas e verificação automática.

## Componentes sugeridos

1. **RAG sobre o projeto**
   - Indexar o código da worktree ativa: símbolos, trechos e docs (CLAUDE.md, constitution, README).
   - Busca híbrida (palavra-chave + embeddings) para entregar só os trechos relevantes ao prompt, em vez de despejar arquivos inteiros.
   - Reindexar de forma incremental quando arquivos mudam (o Bento já observa o disco pelo Theia e pelo git).

2. **Agente com planejador e executor**
   - Passo 1: planejar em etapas pequenas (cada uma cabe no contexto do modelo menor).
   - Passo 2: executar uma etapa por vez com ferramentas (ler, editar, buscar, rodar testes).
   - Passo 3: verificar (typecheck, lint, testes) e tentar de novo com o erro como contexto.
   - Reaproveitar o feed de atividade que já existe no chat para mostrar o que o harness está fazendo.

3. **MCPs como ferramentas**
   - Expor capacidades por MCP (arquivos, git, terminal, busca no RAG, docs externas) em vez de código solto no prompt.
   - Permite trocar de modelo sem refazer as integrações.

4. **Memória e regras do projeto**
   - Injetar automaticamente as regras do projeto (constitution, padrões de código) como contexto fixo e curto.
   - Guardar decisões e aprendizados da sessão para reutilizar.

5. **Roteamento de modelos**
   - Modelo menor para tarefas simples (renomear, explicar, buscar); modelo maior só quando o plano ou a verificação falharem.
   - Combina com o seletor de modelos e esforço que o chat já tem.

6. **Avaliação**
   - Conjunto fixo de tarefas de teste para medir se o harness realmente melhora o resultado do modelo menor (taxa de acerto, custo, tempo), antes de adotar.

## Onde encaixa no Bento

- Camada nova no main process, ao lado de `claude-accounts` e `chat-ux`: uma feature (por exemplo `agent-harness`) com porta de domínio no `core-domain` e adaptadores em `desktop-shell/src/main/features/`.
- Mantém a arquitetura atual: use cases e gateways no domínio, IPC validado com zod, renderer só via hooks.
- O chat passaria a escolher entre "Claude CLI direto" e "harness com modelo X".

## Perguntas em aberto

- Qual modelo menor: Haiku via API, ou modelo local (Ollama e similares)? Isso muda custo, privacidade e qualidade.
- Autenticação: modelos via API usam chave de API. Ver a questão de termos de uso do login de assinatura antes de decidir (a documentação oficial do Claude Code restringe o uso de login de assinatura em produtos de terceiros).
- Onde guardar o índice do RAG (por worktree, por projeto) e como limitar o tamanho.
- Qual framework de agente usar ou se vale um loop próprio simples.

## Próximo passo sugerido

Pesquisa curta (como Continue, Cline, Aider e OpenCode estruturam contexto e agente), depois um protótipo pequeno: RAG simples sobre uma worktree + um modelo menor + 3 ferramentas, medido contra um conjunto de tarefas fixas.
