import { describe, expect, it } from 'vitest';
import { takeNewTabRequest } from '../../../shared/ui';
import { newTabFromField } from './newTabFromField';

describe('campo de aba nova da lateral', () => {
  it('Enter pede a aba com tag e título; vazio pede sem nome; Esc não pede', () => {
    expect(newTabFromField('p', 'feat: login')).toBe(true);
    expect(takeNewTabRequest('p')).toEqual({ tag: 'feat', title: 'login' });
    newTabFromField('p', '');
    expect(takeNewTabRequest('p')).toEqual({});
    expect(newTabFromField('p', null)).toBe(false);
    expect(takeNewTabRequest('p')).toBeNull();
  });
});
