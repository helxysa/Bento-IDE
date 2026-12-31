# System design do Bento (visual)

Regras visuais que a Heloysa aprovou. Vale para telas, modais e botões novos.

## Ideia geral
- Estilo inspirado no tmux: linhas finas, tudo compacto, parecendo menor e mais simples.
- Sem cara de "feito por IA": nada de chips coloridos, badges, ícones decorativos ou textos de status desnecessários. Avisos só quando mudam o que a pessoa faz (ex.: "use ↺ para reiniciar" só depois de mudar algo).

## Tipografia
- Fonte do app em tudo, inclusive nos cabeçalhos estilo tmux: `"Inter", "Ubuntu", system-ui, sans-serif` (`renderer/styles.css`).
- Não usar fonte monoespaçada em cabeçalho nem em texto de interface. Mono só para código, nomes de ferramentas, comandos e caminhos.
- Tamanhos: `text-[11px]` para texto e cabeçalhos, `text-[12px]` para títulos de bloco, `text-[10.5px]` para listas técnicas em mono. Peso `font-medium` (evitar `font-semibold`/negrito).
- Rótulos em português, com a primeira letra maiúscula ("Ferramentas", "Servidores MCP do Claude do Bento").

## Cores
- Só pelo nome do `@theme` (`renderer/styles.css`), nunca `#hex` em `.tsx` (FF-18): `bg-fundo` `#0c0d0f` (tela), `bg-barra` `#101113` (barras e colunas fixas), `bg-cartao` `#151619` (área de trabalho, modais, menus e blocos), `bg-controle` `#1a1b1f` (campos), `border-linha` `#222327`.
- Formato: a área de trabalho é cartão; lateral e painel são colunas retas com `bg-barra`, separador e cabeçalho `h-9`; modal segue o padrão abaixo.
- Bordas: `white/[0.08]`; a borda externa do modal pode ser `white/[0.14]`.
- Texto: `zinc-100` (títulos), `zinc-400` (descrição), `zinc-500` (secundário).
- Destaque: violeta (`violet-300` no bloco do cabeçalho, `violet-400/70` em chave ligada, bolinha `violet-300`). Erro: `rose-300`.

## Cartões (área de trabalho)
- Explorador, editor, painel de baixo e CLI: borda `white/[0.08]`, raio 10px, fundo `bg-cartao`, folga de 8px sobre o `bg-fundo`. A barra de ícones fica fora. Sem sombra, desfoque ou transição.
- Cor do workspace (`--bento-accent`): borda do cartão em foco e linha da aba ativa; sem cor, violeta. Verde, âmbar e rosa de estado não mudam.

## Modais (padrão "status line")
- Referências: Ferramentas (`ToolsSettingsModal.tsx`) e Code Review (`DiffReviewModal.tsx`).
- Fiscalizado em parte pelo FF-15 (`tests/fitness/design-system.fitness.spec.ts`).
- Cabeçalho de `h-7`, como uma barra do tmux: bloco violeta à esquerda com o nome da tela, texto curto de contexto ao lado e `✕` à direita. Mesma fonte do app (ver Tipografia).
- Caixa externa `rounded-md` com borda fina; dentro, blocos arredondados (`rounded-md`, borda `white/[0.08]`, fundo `bg-cartao`).
- Fecha com Esc e com clique fora.

## Controles
- Botões de ícone `h-6 w-6`, `rounded-md`, borda `white/[0.08]`, fundo `white/[0.04]`, hover `white/[0.09]`; ícones lucide em `size 12`, `strokeWidth 1.6`.
- Barra de abas: abas, "+" e botões (Terminal, Navegador, Recursos, Skills, Quadro, CLI, Modificados, branches) são segmentos retos da altura toda da barra (`h-9`), separados por linha fina `white/[0.08]` (`BAR_SEGMENT` e `BAR_SEGMENT_TONES` em `shared/ui/barSegment.ts`, `ToolbarButton` para ícone + nome). A altura inteira é a área de clique. As abas nunca mostram barra de rolagem: a faixa rola pela roda do mouse, a aba ativa fica à vista, o "+" fica fora dela e o texto das branches à direita encurta em janela estreita. Aba ativa: fundo `bg-fundo` com linha de 2px no topo na cor do workspace; tela aberta pelo botão: a mesma linha (o botão alterna, ex.: Quadro). → FF-15
- Bloco das branches da aba: com várias worktrees ou texto comprido começa recolhido (só o ícone); clicar abre e fecha.
- Alvo de clique de ~32 px sem aumentar o visual: área transparente em volta (`HIT_AREA_ICON`/`HIT_AREA_SMALL`/`HIT_AREA_GUTTER` em `shared/ui/hitArea.ts`) e `gap-2` entre botões vizinhos para não clicar no errado; foco por teclado com `FOCUS_RING` (violeta). Linha de lista clicável inteira; botões dentro dela não propagam o clique.
- Hover instantâneo: realce de fundo/cor/opacidade sem `transition-*` (a animação de 150 ms parece atraso). Só movimento de estado (chave, seta que gira) pode animar. → FF-27
- Chave liga/desliga pequena (`h-4 w-7`), sem texto "ligado/desligado" ao lado.
- Indicador de novidade = bolinha de 6px no canto do ícone (ex.: globo do navegador), sem número nem texto.
- Chip "Skills": verde (`tone: success`) com as skills do Bento em dia no projeto; bolinha violeta quando falta alguma ou há atualização. A pergunta de instalar é um popover sob o chip, que esconde a view do Theia (com foto) enquanto aberto.
- Aba que não abriu: o motivo em `rose-300` num segmento logo depois do "+", com `✕`, e some sozinho em 8 s. Fica na barra porque a view do Theia cobre a área de baixo.
- Aviso de versão nova: só o ↺ do Claude fica laranja (`tone: warning`), com a dica "Bento vX pronto. Clique para reiniciar…" (no Portable do Windows, "Bento vX disponível. Clique para abrir a página de download."); nada de chip na barra da janela. A versão que roda vai no cabeçalho de Ferramentas.
- Lembretes: ícone de etiqueta (bolinha violeta com algum aberto); menu com os abertos, "Concluídos (n)" recolhido e o campo "Novo lembrete"; clicar abre o lembrete inteiro (título, texto, Salvar, Concluir/Reabrir, Ver no Quadro, Remover). No Quadro, cada lembrete é um post-it amarelo na moldura "Lembretes"; concluído fica riscado e apagado.

## Lateral de Workspaces
- À esquerda, abaixo da barra da janela: aberta `w-56`, encolhida `w-7`, fundo `bg-barra`, linha `white/[0.08]`. → `WorkspaceSidebar.tsx`
- Disclosure, não árvore: o nome entra no workspace (no que já está aberto, abre e fecha a lista); a seta, na ponta direita, só abre e fecha. Bolinha verde de 6px = Claude rodando.
- Cor do workspace: marca de 3px encostada antes do nome (não na borda). A aba atual leva a mesma marca e um fundo leve na cor (400/12); sem cor, violeta. Se a aba atual não está à vista (recolhido ou sem aba), o fundo vai na linha do workspace.
- Sem linha com o nome da pasta (ele fica no alto). Com 2+ pastas, grupos separados por linha fina, pasta na dica; só a pasta sem aba mostra o nome.
- À direita do nome, sempre à vista: lembretes, "Ordem e cor", Quadro e a seta. Quadro de outro workspace: entra nele e abre abaixo das abas.
- Linhas e botões de linha com 32px (`h-8`): empilhados, não cabe área transparente sem uma invadir a outra. A seta é `w-8`; os outros controles, `w-6`, sem área de clique ampliada. Abas e pasta recuam 18px.
- Detalhes (conversa, branch, memória) na dica da linha, não na linha.
