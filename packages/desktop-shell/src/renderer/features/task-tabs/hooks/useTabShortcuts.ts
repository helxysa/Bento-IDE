import { useEffect } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type TabShortcut, tabShortcutOf } from '../../../../shared/keyboard/tabShortcuts';
import { isTerminalToggleKey } from '../model/tabShortcuts';

/**
 * Alt+1…9 e Alt+T: digitados na barra das abas (esta janela) ou dentro do editor/terminal (a view do
 * Theia avisa pelo main). Ctrl+J só vale aqui; dentro do Theia ele já tem o próprio.
 */
export function useTabShortcuts(
  tabs: ReadonlyArray<TaskTabDto>,
  switchTab: (tabId: string) => Promise<void>,
  openNewTab: () => Promise<void>,
  toggleTerminal: () => Promise<void>
): void {
  useEffect(() => {
    const run = (shortcut: TabShortcut) => {
      if (shortcut.kind === 'new') {
        void openNewTab();
        return;
      }
      const target = tabs[shortcut.position - 1];
      if (target) {
        void switchTab(target.id);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTerminalToggleKey(event)) {
        event.preventDefault();
        void toggleTerminal();
        return;
      }
      const shortcut = tabShortcutOf({ code: event.code, alt: event.altKey, control: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey });
      if (shortcut) {
        event.preventDefault();
        run(shortcut);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const stopListening = window.bentoApi.taskTabs.onTabShortcut(run);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopListening();
    };
  }, [tabs, switchTab, openNewTab, toggleTerminal]);
}
