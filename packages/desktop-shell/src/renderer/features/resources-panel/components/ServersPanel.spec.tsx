import { type ServerDto, type ServersDto } from '@bento/core-domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { confirmText } from '../model/panelItems';
import { menuEntries } from './ServerRow';
import { ServersList, type ServersListProps } from './ServersList';
import { CollapsedStrip } from './CollapsedStrip';

const base: ServerDto = {
  id: 'a',
  pid: 1,
  title: 'backend',
  folder: '/p/backend',
  name: 'node',
  ports: [3333],
  memoryBytes: 430 * 1024 ** 2,
  state: 'ligado',
  reason: null,
  canStart: true,
  tabs: [{ id: 't1', title: 'login' }],
  orphan: false,
  unseen: false
};

const list: ServersDto = { ok: true, ticket: 'l1', projectName: 'boss2.0', freeBytes: 5 * 1024 ** 3, readAt: '2026-12-30T12:00:00.000Z', items: [base] };

const render = (changes: Partial<ServersListProps> = {}) =>
  renderToStaticMarkup(
    <ServersList
      list={list}
      failed={false}
      activeTabId="t1"
      errors={{}}
      onToggle={() => undefined}
      onRestart={() => undefined}
      onForget={() => undefined}
      onOpenTerminal={() => undefined}
      onCollapse={() => undefined}
      color={null}
      collapsed={new Set()}
      onToggleExpanded={() => undefined}
      onShowTab={() => undefined}
      {...changes}
    />
  );

describe('painel de servidores', () => {
  it('cabeçalho, memória e a linha do servidor', () => {
    const html = render();
    expect(html).toContain('Servidores · boss2.0');
    expect(html).toContain('430 MB em uso · 5,0 GB livres');
    expect(html).toContain('backend');
    expect(html).toContain(':3333');
    expect(html).toMatch(/title="node · 430 MB · login/);
    expect(html).toContain('aria-label="Desligar backend"');
  });

  it('desligado liga; sem receita não tem botão de ligar e diz o motivo', () => {
    const off = { ...base, pid: null, state: 'desligado' as const, memoryBytes: 0 };
    expect(render({ list: { ...list, items: [off] } })).toContain('aria-label="Ligar backend"');
    const noRecipe = { ...off, canStart: false, reason: 'o comando tem senha ou token' };
    const html = render({ list: { ...list, items: [noRecipe] } });
    expect(html).not.toContain('aria-label="Ligar backend"');
    expect(html).toContain('o comando tem senha ou token');
  });

  it('falhou mostra o motivo e o caminho para o terminal; leitura com falha diz que não sabe', () => {
    const failed = { ...base, pid: null, state: 'falhou' as const, reason: 'saiu com código 1' };
    const html = render({ list: { ...list, items: [failed] } });
    expect(html).toContain('saiu com código 1');
    expect(html).toContain('Abrir terminal');
    expect(render({ failed: true })).toContain('Não sei o que mudou depois');
  });

  it('as abas do servidor são linhas; a atual marcada na cor do workspace; recolhido esconde', () => {
    const two = { ...base, tabs: [...base.tabs, { id: 't2', title: 'pix' }] };
    const html = render({ list: { ...list, items: [two] }, color: 'laranja' });
    expect(html).toMatch(/aria-current="page"[^>]*>.*?bg-orange-400\/70.*?login/);
    expect(html).toContain('pix');
    expect(html).toContain('aria-label="Recolher backend"');
    const closed = render({ list: { ...list, items: [two] }, collapsed: new Set(['a']) });
    expect(closed).not.toContain('pix<');
    expect(closed).toContain('aria-label="Expandir backend"');
  });

  it('ligando diz que está ligando, mesmo recolhido; aba fechada diz sem aba', () => {
    const starting = { ...base, state: 'ligando' as const };
    expect(render({ list: { ...list, items: [starting] }, collapsed: new Set(['a']) })).toContain('ligando…');
    const orphan = { ...base, tabs: [], orphan: true };
    expect(render({ list: { ...list, items: [orphan] } })).toContain('sem aba');
  });

  it('menu: o que cada estado oferece', () => {
    expect(menuEntries(base)).toEqual(['Copiar', 'Reiniciar']);
    expect(menuEntries({ ...base, pid: null, state: 'desligado' })).toEqual(['Copiar', 'Tirar da lista']);
  });

  it('confirmação diz as abas que usam', () => {
    expect(confirmText({ kind: 'stop', item: base })).toEqual({ title: 'Desligar "backend"?', description: 'Usado por login.', confirmLabel: 'Desligar' });
    expect(confirmText({ kind: 'restart', item: { ...base, orphan: true } })).toEqual({ title: 'Reiniciar "backend"?', description: 'A aba que subiu este servidor já fechou ou não foi identificada.', confirmLabel: 'Reiniciar' });
  });

  it('tira encolhida: contagem dos ligados e bolinha de item novo', () => {
    const html = renderToStaticMarkup(<CollapsedStrip list={{ ...list, items: [{ ...base, unseen: true }] }} failed={false} onExpand={() => undefined} />);
    expect(html).toContain('aria-label="Abrir o painel de servidores"');
    expect(html).toContain('Servidores: 1 ligados às');
    expect(html).toContain('bg-violet-300');
    expect(html).toContain('>1<');
  });

  it('nada rodando', () => {
    expect(render({ list: { ...list, items: [] } })).toContain('Nenhum servidor neste projeto');
  });
});
