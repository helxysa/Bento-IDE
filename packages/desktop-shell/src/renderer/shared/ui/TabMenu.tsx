import { type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { TabMenuList, type TabMenuListProps } from './TabMenuList';
import { tabMenuPosition } from './tabMenuPosition';
import { useCloseOnOutside } from './useCloseOnOutside';
import { useCoverView } from './viewCover';

export interface TabMenuProps extends TabMenuListProps {
  readonly position: { readonly x: number; readonly y: number };
  readonly onClose: () => void;
}

const WIDTH = 200;

/** Setas sobem e descem pelos itens. */
function moveFocus(event: KeyboardEvent<HTMLDivElement>): void {
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (!step) {
    return;
  }
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  const next = items.indexOf(document.activeElement as HTMLElement) + step;
  items[(next + items.length) % items.length]?.focus();
}

/** Botão direito (ou Shift+F10) numa aba, na barra ou na lateral. Fica por cima da view do IDE. */
export function TabMenu({ position, onClose, onRename, onSetTag, tag }: TabMenuProps) {
  const ref = useCloseOnOutside(true, onClose);
  useCoverView(true);
  const box = tabMenuPosition(position, { width: window.innerWidth, height: window.innerHeight }, WIDTH);
  return createPortal(
    <div ref={ref} role="menu" aria-label="Aba" data-testid="tab-menu" style={box} onKeyDown={moveFocus} className="fixed z-[1000] overflow-y-auto rounded-md border border-white/[0.14] bg-[#1b1d23] p-1 text-[11px] shadow-2xl">
      <TabMenuList
        tag={tag}
        onRename={() => { onClose(); onRename(); }}
        onSetTag={(next) => { onClose(); onSetTag(next); }}
      />
    </div>,
    document.body
  );
}
