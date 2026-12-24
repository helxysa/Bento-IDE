import { type CommandHistoryEntry, pendingSections, shortFolder } from './commandHistory.js';

/** Ações do topo do painel; cada uma devolve se o main aceitou. */
export interface PendingActions {
  readonly rerun: (entryId: string) => Promise<boolean>;
  readonly setAutoRestart: (entryId: string, on: boolean) => Promise<boolean>;
}

const AUTO_RESTART_HINT = 'Depois de reiniciar o computador, este comando volta a rodar sozinho, na mesma pasta.';
const AUTO_RESTART_REFUSED = 'Este comando não religa sozinho (pode fazer estrago rodando duas vezes: sudo, rm, migration, deploy, push...). Use "Rodar de novo".';

/**
 * Topo do painel "Comandos": "Interrompidos pelo desligamento" (rodar de novo com um clique, nunca
 * sozinho sem a marca) e "Rodando agora" (marcar "Religar sozinho" antes de desligar). Vazio = null.
 */
export function pendingNode(entries: ReadonlyArray<CommandHistoryEntry>, actions: PendingActions): HTMLElement | null {
  const { interrupted, running } = pendingSections(entries);
  if (interrupted.length === 0 && running.length === 0) {
    return null;
  }
  const node = element('div', 'bento-command-history-pending', '');
  if (interrupted.length > 0) {
    node.appendChild(element('p', 'bento-command-history-heading', 'Interrompidos pelo desligamento'));
    interrupted.forEach((entry) => node.appendChild(pendingRow(entry, actions, true)));
  }
  if (running.length > 0) {
    node.appendChild(element('p', 'bento-command-history-heading', 'Rodando agora'));
    running.forEach((entry) => node.appendChild(pendingRow(entry, actions, false)));
  }
  return node;
}

function pendingRow(entry: CommandHistoryEntry, actions: PendingActions, interrupted: boolean): HTMLElement {
  const row = element('div', 'bento-command-history-pending-row', '');
  row.title = entry.cwd;
  row.append(
    element('span', 'bento-command-history-command', entry.command.split('\n')[0] ?? ''),
    element('span', 'bento-command-history-cwd', shortFolder(entry.cwd)),
    autoRestartToggle(entry, actions)
  );
  if (interrupted) {
    const button = element('button', 'bento-command-history-rerun theia-button secondary', 'Rodar de novo');
    button.title = 'Roda este comando de novo num terminal, na pasta original';
    button.addEventListener('click', () => {
      button.disabled = true;
      void actions.rerun(entry.id).then((ok) => {
        button.disabled = ok;
      });
    });
    row.appendChild(button);
  }
  return row;
}

function autoRestartToggle(entry: CommandHistoryEntry, actions: PendingActions): HTMLElement {
  const label = element('label', 'bento-command-history-auto', '');
  const box = element('input', '', '');
  box.type = 'checkbox';
  box.checked = entry.autoRestart === true;
  box.disabled = entry.autoRestartAllowed !== true;
  label.title = box.disabled ? AUTO_RESTART_REFUSED : AUTO_RESTART_HINT;
  label.classList.toggle('bento-command-history-auto-disabled', box.disabled);
  box.addEventListener('change', () => {
    const wanted = box.checked;
    void actions.setAutoRestart(entry.id, wanted).then((ok) => {
      box.checked = ok ? wanted : !wanted;
    });
  });
  label.append(box, document.createTextNode('Religar sozinho'));
  return label;
}

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
