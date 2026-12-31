import { type TabLeftoversDto } from '@bento/core-domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeftoversModal } from './LeftoversModal';

const render = (list: TabLeftoversDto) =>
  renderToStaticMarkup(<LeftoversModal title="Login" list={list} onConfirm={() => undefined} onCancel={() => undefined} />);
const base = { name: 'node', ports: [3333], folder: 'backend', memoryBytes: 430 * 1024 ** 2, usedBy: [], folderRemoved: false };

describe('LeftoversModal', () => {
  it('uma linha por item: caixa no solto, aviso no preso e na pasta que vai ser apagada', () => {
    const html = render({
      ok: true,
      ticket: 'l1',
      items: [
        { ...base, pid: 1, attached: false, usedBy: ['Contratos'] },
        { ...base, pid: 2, attached: true, folderRemoved: true }
      ]
    });
    expect(html.match(/type="checkbox"/g)).toHaveLength(1);
    expect(html).toContain(':3333');
    expect(html).toContain('backend');
    expect(html).toContain('430 MB');
    expect(html).toContain('usado por Contratos');
    expect(html).toContain('para junto com a aba');
    expect(html).toContain('a pasta será apagada');
    expect(html).toContain('Fechar e manter');
  });

  it('sem leitura, diz que não conferiu e deixa fechar', () => {
    const html = render({ ok: false, ticket: '', items: [] });
    expect(html).toContain('Não deu para conferir o que esta aba deixou rodando');
    expect(html).toContain('Fechar mesmo assim');
  });
});
