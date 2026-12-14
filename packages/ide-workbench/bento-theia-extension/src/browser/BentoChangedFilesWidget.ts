import { BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import { type ChangedFile, groupChangedFiles } from './changedFiles.js';

export const BENTO_CHANGED_FILES_WIDGET_ID = 'bento-changed-files';

const STATUS_LETTER: Record<ChangedFile['status'], string> = { created: 'A', modified: 'M', deleted: 'D', committed: 'C' };
const STATUS_TITLE: Record<ChangedFile['status'], string> = {
  created: 'Novo',
  modified: 'Alterado',
  deleted: 'Apagado',
  committed: 'Commitado nesta branch'
};

export interface ChangedFilesWidgetDeps {
  readonly open: (path: string) => void;
  readonly iconOf: (path: string) => string;
}

/**
 * Parte "Modificados" do explorador: arquivos alterados na sessão (pasta da aba e worktrees que o
 * Claude tocou fora dela). Clique abre no editor; apagado só aparece.
 */
export class BentoChangedFilesWidget extends BaseWidget {
  private files: ReadonlyArray<ChangedFile> = [];

  public constructor(private readonly deps: ChangedFilesWidgetDeps) {
    super();
    this.id = BENTO_CHANGED_FILES_WIDGET_ID;
    this.title.label = 'Modificados';
    this.title.caption = 'Arquivos alterados nesta sessão';
    this.addClass('bento-changed-files');
    this.render();
  }

  public setFiles(files: ReadonlyArray<ChangedFile>): void {
    const same = files.length === this.files.length && files.every((file, index) => sameFile(file, this.files[index]));
    this.files = files;
    if (!same) {
      this.render();
    }
  }

  private render(): void {
    this.title.label = this.files.length > 0 ? `Modificados (${this.files.length})` : 'Modificados';
    this.node.replaceChildren();
    if (this.files.length === 0) {
      this.node.appendChild(element('p', 'bento-changed-files-empty', 'Nenhum arquivo alterado.'));
      return;
    }
    for (const group of groupChangedFiles(this.files)) {
      if (group.name) {
        this.node.appendChild(element('div', 'bento-changed-files-group', group.name));
      }
      for (const file of group.files) {
        this.node.appendChild(this.row(file));
      }
    }
  }

  private row(file: ChangedFile): HTMLElement {
    const row = element('button', `bento-changed-files-row bento-changed-files-${file.status}`, '');
    row.title = `${STATUS_TITLE[file.status]}: ${file.path}`;
    row.disabled = file.status === 'deleted';
    row.appendChild(element('span', `bento-changed-files-icon ${this.deps.iconOf(file.path)}`, ''));
    const slash = file.label.lastIndexOf('/');
    row.appendChild(element('span', 'bento-changed-files-name', file.label.slice(slash + 1)));
    row.appendChild(element('span', 'bento-changed-files-dir', slash > 0 ? file.label.slice(0, slash) : ''));
    row.appendChild(element('span', 'bento-changed-files-status', STATUS_LETTER[file.status]));
    row.addEventListener('click', () => this.deps.open(file.path));
    return row;
  }
}

function sameFile(a: ChangedFile, b: ChangedFile | undefined): boolean {
  return b !== undefined && a.path === b.path && a.status === b.status && a.group === b.group;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
