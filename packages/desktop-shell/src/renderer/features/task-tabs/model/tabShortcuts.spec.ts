import { describe, expect, it } from 'vitest';
import { renamedTitle } from './tabShortcuts';

describe('nome das abas', () => {
  it('renomear: vazio ou igual ao atual não muda; o resto vai sem espaços nas pontas', () => {
    expect(renamedTitle('   ', 'Aba 1')).toBeNull();
    expect(renamedTitle(' Aba 1 ', 'Aba 1')).toBeNull();
    expect(renamedTitle('  Login SSO ', 'Aba 1')).toBe('Login SSO');
  });
});
