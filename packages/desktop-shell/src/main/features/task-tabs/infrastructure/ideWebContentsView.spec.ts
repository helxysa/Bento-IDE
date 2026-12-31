import { describe, expect, it, vi } from 'vitest';

const created: Array<{ readonly webPreferences: Record<string, unknown> }> = [];

vi.mock('electron', () => ({
  shell: {},
  WebContentsView: class {
    webContents = { setWindowOpenHandler: vi.fn(), on: vi.fn() };
    setBackgroundColor = vi.fn();
    constructor(options: { readonly webPreferences: Record<string, unknown> }) {
      created.push(options);
    }
  }
}));

const { createIdeWebContentsView, ideViewBounds } = await import('./ideWebContentsView');

describe('createIdeWebContentsView: aba nova não recompila o Theia (R67)', () => {
  it('guarda o código compilado do bundle já na primeira carga', () => {
    createIdeWebContentsView(null, {} as never);

    expect(created.at(-1)?.webPreferences['v8CacheOptions']).toBe('bypassHeatCheck');
  });
});

describe('ideViewBounds: a view nativa não passa por cima da lateral nem do chat (R89)', () => {
  it('recua dos dois lados e nunca fica com largura negativa', () => {
    expect(ideViewBounds({ width: 1000, height: 700 }, 300, 224)).toEqual({ x: 224, y: 72, width: 476, height: 628 });
    expect(ideViewBounds({ width: 500, height: 700 }, 400, 224).width).toBe(0);
    expect(ideViewBounds({ width: 1000, height: 700 }, 0)).toEqual({ x: 0, y: 72, width: 1000, height: 628 });
  });
});
