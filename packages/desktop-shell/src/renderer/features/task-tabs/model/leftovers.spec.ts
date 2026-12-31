import { type TabLeftoverDto, type TabLeftoversDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { choiceOf, closeButtonLabel, initialChecked, needsReview } from './leftovers';

const item = (pid: number, changes: Partial<TabLeftoverDto> = {}): TabLeftoverDto => ({
  pid,
  name: 'node',
  ports: [],
  folder: '.',
  memoryBytes: 1,
  attached: false,
  usedBy: [],
  folderRemoved: false,
  ...changes
});
const list = (items: TabLeftoverDto[], ok = true): TabLeftoversDto => ({ ok, ticket: 'l1', items });

describe('aviso ao fechar a aba', () => {
  it('só aparece com item solto ou quando não deu para conferir', () => {
    expect(needsReview(list([]))).toBe(false);
    expect(needsReview(list([item(1, { attached: true })]))).toBe(false);
    expect(needsReview(list([item(1)]))).toBe(true);
    expect(needsReview(list([], false))).toBe(true);
  });

  it('marca o solto com porta que só esta aba usa; sem porta (pode ser um programa aberto) não', () => {
    const port = { ports: [3333] };
    const items = [item(1, port), item(2, { ...port, usedBy: ['Contratos'] }), item(3, { ...port, attached: true }), item(4)];
    expect(initialChecked(list(items))).toEqual([1]);
  });

  it('nada marcado fecha sem desligar, e o botão diz isso', () => {
    expect(choiceOf(list([item(1)]), [])).toBeUndefined();
    expect(choiceOf(list([item(1)]), [1])).toEqual({ ticket: 'l1', pids: [1] });
    expect(closeButtonLabel(list([item(1)]), 1)).toBe('Desligar e fechar');
    expect(closeButtonLabel(list([item(1)]), 0)).toBe('Fechar e manter');
    expect(closeButtonLabel(list([], false), 0)).toBe('Fechar mesmo assim');
  });
});
