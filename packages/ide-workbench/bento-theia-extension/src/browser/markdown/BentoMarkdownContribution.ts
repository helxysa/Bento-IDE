import { ApplicationShell, type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { type Widget } from '@theia/core/lib/browser/widgets/widget';
import {
  type TabBarToolbarContribution,
  type TabBarToolbarRegistry
} from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { type CommandContribution, type CommandRegistry } from '@theia/core/lib/common/command';
import { PreferenceScope, PreferenceService } from '@theia/core/lib/common/preferences';
import { inject, injectable } from '@theia/core/shared/inversify';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { EditorWidget } from '@theia/editor/lib/browser/editor-widget';
import { BentoMarkdownOpenHandler, isMarkdownUri } from './BentoMarkdownOpenHandler.js';
import { BentoMarkdownPreviewWidget } from './BentoMarkdownPreviewWidget.js';

const EDIT_COMMAND = { id: 'bento.markdown.edit', label: 'Editar Markdown', iconClass: 'codicon codicon-edit' };
const PREVIEW_COMMAND = { id: 'bento.markdown.preview', label: 'Visualizar Markdown', iconClass: 'codicon codicon-open-preview' };
const WORD_WRAP_KEY = 'editor.wordWrap';

/**
 * `.md` abre renderizado; o lápis na barra da aba troca para o editor de texto e o olho volta.
 * Também liga a quebra de linha do editor por padrão (respeita quem já escolheu outro valor).
 */
@injectable()
export class BentoMarkdownContribution implements CommandContribution, TabBarToolbarContribution, FrontendApplicationContribution {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  @inject(EditorManager)
  private readonly editors: EditorManager;

  @inject(BentoMarkdownOpenHandler)
  private readonly previews: BentoMarkdownOpenHandler;

  @inject(PreferenceService)
  private readonly preferences: PreferenceService;

  public async onStart(): Promise<void> {
    await this.preferences.ready;
    const inspection = this.preferences.inspect(WORD_WRAP_KEY);
    if (inspection?.globalValue === undefined && inspection?.workspaceValue === undefined) {
      await this.preferences.set(WORD_WRAP_KEY, 'on', PreferenceScope.User).catch(() => undefined);
    }
  }

  public registerCommands(commands: CommandRegistry): void {
    commands.registerCommand(EDIT_COMMAND, {
      isEnabled: (widget?: Widget) => !!this.previewOf(widget),
      isVisible: (widget?: Widget) => !!this.previewOf(widget),
      execute: (widget?: Widget) => this.edit(this.previewOf(widget))
    });
    commands.registerCommand(PREVIEW_COMMAND, {
      isEnabled: (widget?: Widget) => !!this.markdownEditorOf(widget),
      isVisible: (widget?: Widget) => !!this.markdownEditorOf(widget),
      execute: (widget?: Widget) => this.preview(this.markdownEditorOf(widget))
    });
  }

  public registerToolbarItems(toolbar: TabBarToolbarRegistry): void {
    toolbar.registerItem({ id: EDIT_COMMAND.id, command: EDIT_COMMAND.id, icon: EDIT_COMMAND.iconClass, tooltip: 'Editar', priority: 0 });
    toolbar.registerItem({ id: PREVIEW_COMMAND.id, command: PREVIEW_COMMAND.id, icon: PREVIEW_COMMAND.iconClass, tooltip: 'Visualizar', priority: 0 });
  }

  private previewOf(widget?: Widget): BentoMarkdownPreviewWidget | undefined {
    const target = widget ?? this.shell.currentWidget;
    return target instanceof BentoMarkdownPreviewWidget ? target : undefined;
  }

  private markdownEditorOf(widget?: Widget): EditorWidget | undefined {
    const target = widget ?? this.shell.currentWidget;
    return target instanceof EditorWidget && isMarkdownUri(target.editor.uri) ? target : undefined;
  }

  /** Troca a visualização pelo editor no mesmo lugar da aba. */
  private async edit(preview: BentoMarkdownPreviewWidget | undefined): Promise<void> {
    if (!preview) {
      return;
    }
    const editor = await this.editors.open(preview.uri, { mode: 'activate', widgetOptions: { ref: preview, mode: 'tab-replace' } });
    if (!preview.isDisposed && editor !== (preview as unknown)) {
      preview.close();
    }
  }

  /** Volta para a visualização; com alterações não salvas, o editor continua aberto ao lado. */
  private async preview(editor: EditorWidget | undefined): Promise<void> {
    if (!editor) {
      return;
    }
    const mode = editor.saveable.dirty ? 'tab-after' : 'tab-replace';
    await this.previews.open(editor.editor.uri, { mode: 'activate', widgetOptions: { ref: editor, mode } });
  }
}
