import { describe, expect, it } from 'vitest';
import { resolveRightInset } from './useClaudePanelLayout';

describe('espaço reservado à direita', () => {
  it('soma o chat visível com o painel de servidores; no modo CLI o chat não conta', () => {
    expect(resolveRightInset(true, false, 420, 280)).toBe(700);
    expect(resolveRightInset(true, true, 420, 280)).toBe(280);
    expect(resolveRightInset(false, false, 420, 32)).toBe(32);
  });
});
