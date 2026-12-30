import { describe, expect, it } from 'vitest';
import { LatestByKey } from './LatestByKey';

describe('LatestByKey: "esconder" durante o preparo vence o "mostrar" atrasado', () => {
  it('só o pedido mais novo de cada aba vale', () => {
    const requests = new LatestByKey();
    const show = requests.begin('a');
    const other = requests.begin('b');
    const hide = requests.begin('a');
    expect([show(), hide(), other()]).toEqual([false, true, true]);
  });
});
