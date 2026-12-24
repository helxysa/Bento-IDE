import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type AppUpdateState } from '../hooks/useAppUpdate';
import { dismissUpdate, versionToAnnounce } from '../model/appUpdateView';
import { AppUpdateChip } from './AppUpdateChip';

function state(patch: Partial<AppUpdateState> = {}): AppUpdateState {
  const status = { running: '0.1.44', pending: '0.1.45' };
  return { status, pending: '0.1.45', restarting: false, error: null, restartNow: () => undefined, later: () => undefined, ...patch };
}

describe('Chip "Bento atualizado · Reiniciar" (R75)', () => {
  it('mostra a versão nova, "Reiniciar agora" e "Depois", com a versão que roda na dica', () => {
    const html = renderToStaticMarkup(<AppUpdateChip state={state()} />);
    expect(html).toContain('data-testid="app-update-chip"');
    expect(html).toContain('Bento atualizado para v0.1.45');
    expect(html).toContain('Reiniciar agora');
    expect(html).toContain('Depois');
    expect(html).toContain('Rodando a v0.1.44');
    expect(html).toContain('Claude e terminais continuam rodando');
  });

  it('sem versão nova não aparece; reiniciando trava os botões; falha aparece', () => {
    expect(renderToStaticMarkup(<AppUpdateChip state={state({ pending: null })} />)).toBe('');
    const busy = renderToStaticMarkup(<AppUpdateChip state={state({ restarting: true })} />);
    expect(busy).toContain('Reiniciando…');
    expect(busy).toContain('disabled');
    const failed = renderToStaticMarkup(<AppUpdateChip state={state({ error: 'Não deu para guardar onde você estava' })} />);
    expect(failed).toContain('não reiniciou');
    expect(failed).toContain('title="Não deu para guardar onde você estava"');
  });

  it('"Depois" esconde a versão até o app fechar; em dia ou igual à que roda, nada', () => {
    expect(versionToAnnounce({ running: '0.1.44', pending: null })).toBeNull();
    expect(versionToAnnounce({ running: '0.1.45', pending: '0.1.45' })).toBeNull();
    expect(versionToAnnounce({ running: '0.1.44', pending: '0.1.46' })).toBe('0.1.46');
    dismissUpdate('0.1.46');
    expect(versionToAnnounce({ running: '0.1.44', pending: '0.1.46' })).toBeNull();
    expect(versionToAnnounce({ running: '0.1.44', pending: '0.1.47' })).toBe('0.1.47');
  });
});
