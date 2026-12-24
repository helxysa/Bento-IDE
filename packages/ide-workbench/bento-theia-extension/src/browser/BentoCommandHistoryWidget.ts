import { BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import { type CommandHistoryEntry, formatClock, formatDuration, plainOutput, shortFolder, statusLabel } from './commandHistory.js';
import { element, pendingNode, type PendingActions } from './commandHistoryPending.js';

export const BENTO_COMMAND_HISTORY_WIDGET_ID = 'bento-command-history';

export interface CommandHistoryWidgetDeps {
  readonly list: () => Promise<ReadonlyArray<CommandHistoryEntry>>;
  readonly output: (entryId: string) => Promise<string | null>;
  /** "Rodar de novo" e "Religar sozinho" (app antigo sem as duas: o topo não aparece). */
  readonly pending?: PendingActions;
}

/**
 * Painel "Comandos", ao lado dos terminais: os comandos que o Claude rodou nesta aba, do mais novo
 * para o mais antigo. Clicar mostra a saída gravada, só leitura. Fechar a aba apaga tudo.
 */
export class BentoCommandHistoryWidget extends BaseWidget {
  private entries: ReadonlyArray<CommandHistoryEntry> = [];
  private openId: string | null = null;
  private readonly pendingSlot = element('div', 'bento-command-history-pending-slot', '');
  private readonly listNode = element('div', 'bento-command-history-list', '');
  private readonly outputNode = element('pre', 'bento-command-history-output', '');

  public constructor(private readonly deps: CommandHistoryWidgetDeps) {
    super();
    this.id = BENTO_COMMAND_HISTORY_WIDGET_ID;
    this.title.label = 'Comandos';
    this.title.caption = 'Comandos que o Claude rodou nesta aba (apagados ao fechar a aba)';
    this.title.iconClass = 'codicon codicon-history';
    this.title.closable = true;
    this.addClass('bento-command-history');
    this.node.tabIndex = 0;
    this.node.append(this.pendingSlot, this.listNode, this.outputNode);
    this.render();
  }

  public async refresh(): Promise<void> {
    this.entries = await this.deps.list().catch(() => this.entries);
    this.render();
  }

  private render(): void {
    this.title.label = this.entries.length > 0 ? `Comandos (${this.entries.length})` : 'Comandos';
    const pending = this.deps.pending ? pendingNode(this.entries, this.deps.pending) : null;
    this.pendingSlot.replaceChildren(...(pending ? [pending] : []));
    this.listNode.replaceChildren();
    if (this.entries.length === 0) {
      this.listNode.appendChild(element('p', 'bento-command-history-empty', 'Nenhum comando ainda. Os comandos que o Claude rodar nesta aba aparecem aqui.'));
    }
    for (const entry of this.entries) {
      this.listNode.appendChild(this.row(entry));
    }
    this.outputNode.hidden = this.openId === null;
  }

  private row(entry: CommandHistoryEntry): HTMLElement {
    const status = statusLabel(entry);
    const row = element('button', `bento-command-history-row bento-command-history-${entry.status}`, '');
    row.classList.toggle('bento-command-history-open', entry.id === this.openId);
    row.title = `${status.text} em ${entry.cwd}`;
    row.append(
      element('span', 'bento-command-history-status', status.icon),
      element('span', 'bento-command-history-time', formatClock(entry.startedAt)),
      element('span', 'bento-command-history-command', entry.command.split('\n')[0] ?? ''),
      element('span', 'bento-command-history-cwd', shortFolder(entry.cwd)),
      element('span', 'bento-command-history-duration', formatDuration(entry.durationMs))
    );
    row.addEventListener('click', () => void this.toggle(entry));
    return row;
  }

  private async toggle(entry: CommandHistoryEntry): Promise<void> {
    if (this.openId === entry.id) {
      this.openId = null;
      this.render();
      return;
    }
    this.openId = entry.id;
    const raw = await this.deps.output(entry.id).catch(() => null);
    const cut = entry.truncated ? '… (início cortado: só o fim da saída foi guardado)\n' : '';
    this.outputNode.textContent = raw === null ? 'Saída não encontrada.' : `$ ${entry.command}\n${cut}${plainOutput(raw)}`;
    this.render();
  }
}
