import { FrontendApplicationContribution, LabelProviderContribution, WidgetFactory } from '@theia/core/lib/browser';
import { ColorContribution } from '@theia/core/lib/browser/color-application-contribution';
import { LocalFileLinkProvider } from '@theia/terminal/lib/browser/terminal-file-link-provider';
import { UrlLinkProvider } from '@theia/terminal/lib/browser/terminal-url-link-provider';
import { ContainerModule } from '@theia/core/shared/inversify';
import { BentoBrowserContribution } from './BentoBrowserContribution.js';
import { BentoChangedFilesContribution } from './BentoChangedFilesContribution.js';
import { BENTO_CHANGED_FILES_WIDGET_ID } from './BentoChangedFilesWidget.js';
import { BENTO_BROWSER_WIDGET_ID, BentoBrowserWidget } from './BentoBrowserWidget.js';
import { BentoExternalFileLabels } from './BentoExternalFileLabels.js';
import { BentoIdeBridgeContribution } from './BentoIdeBridgeContribution.js';
import { BentoIdeDiagnostics } from './BentoIdeDiagnostics.js';
import { BentoIdeEditProposal } from './BentoIdeEditProposal.js';
import { BentoClaudeTerminalContribution } from './BentoClaudeTerminalContribution.js';
import { BentoClaudeTerminalState } from './BentoClaudeTerminalState.js';
import { BentoColorContribution } from './BentoColorContribution.js';
import { BentoDraculaSyntaxContribution } from './BentoDraculaSyntaxContribution.js';
import { BentoSnippetsContribution } from './BentoSnippetsContribution.js';
import { BentoMaterialIconContribution } from './BentoMaterialIconContribution.js';
import { BentoTerminalLinkProvider } from './BentoTerminalLinkProvider.js';
import { BentoUrlLinkProvider } from './BentoUrlLinkProvider.js';
import { BentoBottomTerminal } from './BentoBottomTerminal.js';
import { BentoTerminalCommandRunner } from './BentoTerminalCommandRunner.js';
import { BentoWorkbenchContribution } from './BentoWorkbenchContribution.js';
import { bindBentoMarkdown } from './markdown/bindBentoMarkdown.js';
import { bindBentoPdf } from './pdf/bindBentoPdf.js';
import '../../src/browser/style/bento-soft-rounded.css';
import '../../src/browser/style/bento-material-icons.css';
import '../../src/browser/style/bento-proposal-bar.css';
import '../../src/browser/style/bento-browser.css';
import '../../src/browser/style/bento-changed-files.css';

export default new ContainerModule((bind, _unbind, _isBound, rebind) => {
  // Ctrl+click: abre arquivo (com :linha) ou revela pasta no explorador.
  rebind(LocalFileLinkProvider).to(BentoTerminalLinkProvider).inSingletonScope();
  // Ctrl+click em http/https: navegador do sistema (o main valida e chama shell.openExternal).
  rebind(UrlLinkProvider).to(BentoUrlLinkProvider).inSingletonScope();

  bind(BentoColorContribution).toSelf().inSingletonScope();
  bind(ColorContribution).toService(BentoColorContribution);

  bind(BentoDraculaSyntaxContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoDraculaSyntaxContribution);
  bind(BentoSnippetsContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoSnippetsContribution);

  bind(BentoMaterialIconContribution).toSelf().inSingletonScope();
  bind(LabelProviderContribution).toService(BentoMaterialIconContribution);

  bind(BentoExternalFileLabels).toSelf().inSingletonScope();
  bind(LabelProviderContribution).toService(BentoExternalFileLabels);

  bind(BentoIdeEditProposal).toSelf().inSingletonScope();
  bind(BentoIdeDiagnostics).toSelf().inSingletonScope();
  bind(BentoIdeBridgeContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoIdeBridgeContribution);

  bind(BentoClaudeTerminalState).toSelf().inSingletonScope();
  bind(BentoClaudeTerminalContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoClaudeTerminalContribution);

  // Navegador da aba como aba do editor (o Bento manda abrir pelo botão do globo).
  bind(WidgetFactory)
    .toDynamicValue(() => ({ id: BENTO_BROWSER_WIDGET_ID, createWidget: () => new BentoBrowserWidget() }))
    .inSingletonScope();
  bind(BentoBrowserContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoBrowserContribution);

  // "Modificados" no explorador + abrir sozinho o que o Claude altera (lista vem do main).
  bind(BentoChangedFilesContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoChangedFilesContribution);
  bind(WidgetFactory)
    .toDynamicValue((ctx) => ({
      id: BENTO_CHANGED_FILES_WIDGET_ID,
      createWidget: () => ctx.container.get(BentoChangedFilesContribution).widget
    }))
    .inSingletonScope();

  bind(BentoTerminalCommandRunner).toSelf().inSingletonScope();
  bind(BentoBottomTerminal).toSelf().inSingletonScope();
  bind(BentoWorkbenchContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoWorkbenchContribution);

  bindBentoMarkdown(bind);
  bindBentoPdf(bind);
});
