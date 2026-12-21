/** O que o relayout precisa de um widget Lumino (sem DOM: dá para testar com objetos simples). */
export interface RelayoutWidget {
  readonly isVisible: boolean;
}

/** Área principal do Theia (TheiaDockPanel): ela mesma, as barras de abas e os editores. */
export interface MainAreaLike extends RelayoutWidget {
  tabBars(): Iterable<RelayoutWidget>;
  widgets(): Iterable<RelayoutWidget>;
}

/** Mensagens do Lumino, injetadas para o teste não depender do Theia. */
export interface RelayoutMessenger {
  /** `FitRequest` síncrono: remede mínimo/máximo dos filhos e reposiciona. */
  fit(widget: RelayoutWidget): void;
  /** `ResizeMessage.UnknownSize`: o widget mede o próprio DOM em vez de confiar no cache. */
  resize(widget: RelayoutWidget): void;
}

/** Widgets visíveis da área principal que precisam se remedir, de fora para dentro. */
export function relayoutTargets(mainArea: MainAreaLike): RelayoutWidget[] {
  return [mainArea, ...mainArea.tabBars(), ...mainArea.widgets()].filter((widget) => widget.isVisible);
}

/**
 * Refaz o layout depois que o painel do Claude aparece, some ou muda de largura.
 *
 * O Lumino guarda em cache o mínimo/máximo de cada filho do split (`LayoutItem.fit`, só roda em
 * `_fit`) e só manda `resize` a um filho quando a largura calculada muda (`LayoutItem.update`).
 * O painel direito alterna entre escondido, recolhido (`theia-mod-collapsed`, com `max-width` em
 * CSS) e aberto; quando uma dessas trocas não passa por um `fit`, a área principal fica com a
 * largura antiga: as abas e o editor continuam por baixo do painel do Claude e a barra de rolagem,
 * o "…" e o menu de abas que transbordaram ficam escondidos. Aqui forçamos o `fit` do split e uma
 * medição real (tamanho desconhecido) da área principal, das barras de abas e dos editores.
 */
export function relayoutShell(
  split: RelayoutWidget | null | undefined,
  mainArea: MainAreaLike,
  messenger: RelayoutMessenger
): void {
  if (split?.isVisible) {
    messenger.fit(split);
  }
  for (const widget of relayoutTargets(mainArea)) {
    messenger.resize(widget);
  }
}
