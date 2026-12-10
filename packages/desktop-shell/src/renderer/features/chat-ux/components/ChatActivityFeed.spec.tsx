import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type ChatActivity } from '../../../../shared/contracts/chat-ipc';
import { ChatActivityFeed } from './ChatActivityFeed';

const act = (over: Partial<ChatActivity>): ChatActivity => ({
  id: 'a',
  kind: 'tool',
  label: 'Lendo',
  detail: 'src/a.ts',
  state: 'running',
  parentId: null,
  ...over
});

describe('ChatActivityFeed', () => {
  it('sem ações ainda mostra Pensando...; depois da resposta e sem ações não mostra nada', () => {
    expect(renderToStaticMarkup(<ChatActivityFeed activity={[]} live />)).toContain('Pensando');
    expect(renderToStaticMarkup(<ChatActivityFeed activity={[]} live={false} />)).toBe('');
  });

  it('ao vivo lista ação, alvo e agente com ação aninhada', () => {
    const html = renderToStaticMarkup(
      <ChatActivityFeed
        live
        activity={[
          act({ id: 'ag', kind: 'agent', label: 'Agente', detail: 'Revisar o diff' }),
          act({ id: 'c', label: 'Buscando', detail: 'TODO', parentId: 'ag' })
        ]}
      />
    );
    expect(html).toContain('Agente');
    expect(html).toContain('Revisar o diff');
    expect(html).toContain('Buscando');
    expect(html).toContain('border-l');
  });

  it('depois da resposta vira um resumo recolhido com a contagem', () => {
    const html = renderToStaticMarkup(
      <ChatActivityFeed live={false} activity={[act({ state: 'done' }), act({ id: 'b', state: 'done' })]} />
    );
    expect(html).toContain('<details');
    expect(html).toContain('2 ações');
  });

  it('etapa de status em andamento aparece ao vivo; status concluído some e não conta como ação', () => {
    const status = (over: Partial<ChatActivity>) => act({ kind: 'status', label: 'Aguardando o modelo', detail: '', ...over });
    const live = renderToStaticMarkup(<ChatActivityFeed live activity={[status({ id: 'm1' })]} />);
    expect(live).toContain('Aguardando o modelo');
    const doneOnly = renderToStaticMarkup(<ChatActivityFeed live activity={[status({ id: 'm1', state: 'done' })]} />);
    expect(doneOnly).toContain('Pensando');
    expect(renderToStaticMarkup(<ChatActivityFeed live={false} activity={[status({ id: 'm1', state: 'done' })]} />)).toBe('');
  });
});

describe('ChatActivityFeed — ordem e tempo verbal', () => {
  it('resumo usa o passado e agrupa as ações logo abaixo do agente que as disparou', () => {
    const html = renderToStaticMarkup(
      <ChatActivityFeed
        live={false}
        activity={[
          act({ id: 'ag', kind: 'agent', label: 'Agente', detail: 'Revisar', state: 'done' }),
          act({ id: 'x', label: 'Executando', detail: 'ls', state: 'done' }),
          act({ id: 'c', label: 'Buscando', detail: 'TODO', state: 'done', parentId: 'ag' })
        ]}
      />
    );
    expect(html).toContain('Executou');
    expect(html).toContain('Buscou');
    expect(html.indexOf('TODO')).toBeLessThan(html.indexOf('>ls<'));
  });
});
