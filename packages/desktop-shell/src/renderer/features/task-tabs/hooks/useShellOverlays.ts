import { useState } from 'react';
import { useCoverView } from '../../../shared/ui';

type ModalName = 'accounts' | 'diagnostics' | 'agents' | 'tools' | 'resources';

/** Modais da IDE; enquanto há um aberto, a view do Theia fica coberta. */
export function useShellOverlays() {
  const [open, setOpen] = useState<ReadonlyArray<ModalName>>([]);
  useCoverView(open.length > 0);
  const show = (name: ModalName) => () => setOpen((current) => (current.includes(name) ? current : [...current, name]));
  const hide = (name: ModalName) => () => setOpen((current) => current.filter((item) => item !== name));

  return {
    accountsModalOpen: open.includes('accounts'),
    openAccounts: show('accounts'),
    closeAccounts: hide('accounts'),
    diagnosticsOpen: open.includes('diagnostics'),
    openDiagnostics: show('diagnostics'),
    closeDiagnostics: hide('diagnostics'),
    agentsOpen: open.includes('agents'),
    openAgents: show('agents'),
    closeAgents: hide('agents'),
    /** Quem navega já ativa a aba de destino. */
    dismissAgents: hide('agents'),
    toolsOpen: open.includes('tools'),
    openTools: show('tools'),
    closeTools: hide('tools'),
    resourcesOpen: open.includes('resources'),
    openResources: show('resources'),
    closeResources: hide('resources')
  };
}
