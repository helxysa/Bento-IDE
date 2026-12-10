import { describe, expect, it } from 'vitest';
import { summarizeChange } from './BentoProposalBar.js';

describe('summarizeChange', () => {
  it('conta linhas novas e removidas', () => {
    expect(summarizeChange('a\nb\nc', 'a\nB\nc')).toEqual({ added: 1, removed: 1 });
  });
  it('sem mudança dá zero', () => {
    expect(summarizeChange('a\nb', 'a\nb')).toEqual({ added: 0, removed: 0 });
  });
});
