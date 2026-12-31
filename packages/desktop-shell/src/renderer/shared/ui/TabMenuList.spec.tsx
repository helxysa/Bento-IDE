import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TabMenuList } from './TabMenuList';
import { tabMenuPosition } from './tabMenuPosition';
import { tabNameKey } from './tabNameKey';

const render = (tag?: string) => renderToStaticMarkup(<TabMenuList tag={tag} onRename={() => undefined} onSetTag={() => undefined} />);

describe('menu da aba', () => {
  it('lista as tags, marca a da aba e oferece "Sem tag" mesmo para tag apagada', () => {
    expect(render('feat')).toMatch(/aria-checked="true" data-testid="tab-tag-option-feat"/);
    expect(render('velha')).toContain('tab-tag-none');
    expect(render()).not.toContain('tab-tag-none');
    expect(render()).toContain('data-testid="new-tab-tag"');
  });

  it('não sai da janela', () => {
    expect(tabMenuPosition({ x: 990, y: 690 }, { width: 1000, height: 700 }, 200)).toEqual({ left: 792, top: 460, width: 200, maxHeight: 232 });
  });

  it('Enter confirma e Esc cancela, menos no meio de um acento', () => {
    expect([tabNameKey('Enter', false), tabNameKey('Escape', false), tabNameKey('Enter', true), tabNameKey('a', false)]).toEqual(['confirm', 'cancel', null, null]);
  });
});
