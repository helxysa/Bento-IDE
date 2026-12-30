import { FrontendApplicationContribution, KeybindingContribution, LabelProviderContribution, WidgetFactory } from '@theia/core/lib/browser';
import { ColorContribution } from '@theia/core/lib/browser/color-application-contribution';
import { LocalFileLinkProvider } from '@theia/terminal/lib/browser/terminal-file-link-provider';
import { UrlLinkProvider } from '@theia/terminal/lib/browser/terminal-url-link-provider';
import { ContainerModule } from '@theia/core/shared/inversify';
import { ShellLayoutRestorer } from '@theia/core/lib/browser/shell/shell-layout-restorer';
import { BentoShellLayoutRestorer } from './BentoShellLayoutRestorer';
import { MonacoTextmateService } from '@theia/monaco/lib/browser/textmate/monaco-textmate-service';
import { BentoTextmateService } from './syntax/BentoTextmateService.js';
import { BentoBrowserContribution } from './BentoBrowserContribution.js';
import { BentoChangedFilesContribution } from './BentoChangedFilesContribution.js';
import { BentoChangedLinesContribution } from './BentoChangedLinesContribution.js';
import { BENTO_CHANGED_FILES_WIDGET_ID } from './BentoChangedFilesWidget.js';
import { BENTO_BROWSER_WIDGET_ID, BentoBrowserWidget } from './BentoBrowserWidget.js';
import { BentoExternalFileLabels } from './BentoExternalFileLabels.js';
import { BentoIdeBridgeContribution } from './BentoIdeBridgeContribution.js';
import { FileNavigatorFilter } from '@theia/navigator/lib/browser/navigator-filter';
import { BentoNavigatorFilter } from './files/BentoNavigatorFilter.js';
import { BentoIdeDiagnostics } from './BentoIdeDiagnostics.js';
import { BentoIdeEditProposal } from './BentoIdeEditProposal.js';
import { BentoClaudeTerminalContribution } from './BentoClaudeTerminalContribution.js';
import { BentoFluencyContribution } from './BentoFluencyContribution.js';
import { BentoClaudeTerminalState } from './BentoClaudeTerminalState.js';
import { BentoColorContribution } from './BentoColorContribution.js';
import { BentoDraculaSyntaxContribution } from './BentoDraculaSyntaxContribution.js';
import { BentoSnippetsContribution } from './BentoSnippetsContribution.js';
import { BentoMaterialIconContribution } from './BentoMaterialIconContribution.js';
import { BentoTerminalLinkProvider } from './BentoTerminalLinkProvider.js';
import { BentoUrlLinkProvider } from './BentoUrlLinkProvider.js';
import { BentoBottomTerminal } from './BentoBottomTerminal.js';
import { BentoTerminalCommandRunner } from './BentoTerminalCommandRunner.js';
import { BentoCommandMirrorContribution } from './BentoCommandMirrorContribution.js';
import { BentoCommandHistoryContribution } from './BentoCommandHistoryContribution.js';
import { CommandContribution } from '@theia/core/lib/common/command';
import { TabBarToolbarContribution } from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { BentoWorkbenchContribution } from './BentoWorkbenchContribution.js';
import { BentoFormatKeybinding } from './editor/BentoFormatKeybinding.js';
import { BentoPreferenceDefaults } from './preferences/BentoPreferenceDefaults.js';
import { bindBentoMarkdown } from './markdown/bindBentoMarkdown.js';
import { bindBentoImage } from './image/bindBentoImage.js';
import { bindBentoPdf } from './pdf/bindBentoPdf.js';
import '../../src/browser/style/bento-soft-rounded.css';
import '../../src/browser/style/bento-material-icons.css';
import '../../src/browser/style/bento-proposal-bar.css';
import '../../src/browser/style/bento-browser.css';
import '../../src/browser/style/bento-changed-files.css';
import '../../src/browser/style/bento-command-history.css';
import '../../src/browser/style/bento-changed-lines.css';

export default new ContainerModule((bind, _unbind, _isBound, rebind) => {
  // Explorador da pasta mãe: só as pastas da aba.
  rebind(FileNavigatorFilter).to(BentoNavigatorFilter).inSingletonScope();
  // Ctrl+click: abre arquivo (com :linha) ou revela pasta no explorador.
  rebind(ShellLayoutRestorer).to(BentoShellLayoutRestorer).inSingletonScope();
  rebind(LocalFileLinkProvider).to(BentoTerminalLinkProvider).inSingletonScope();
  // Ctrl+click em http/https: navegador do sistema (o main valida e chama shell.openExternal).
  rebind(UrlLinkProvider).to(BentoUrlLinkProvider).inSingletonScope();

  bind(BentoColorContribution).toSelf().inSingletonScope();
  bind(ColorContribution).toService(BentoColorContribution);

  // Cores Dracula nas gramáticas TextMate das extensões embutidas (Vue, TS/TSX, HTML, CSS).
  rebind(MonacoTextmateService).to(BentoTextmateService).inSingletonScope();
  bind(BentoDraculaSyntaxContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoDraculaSyntaxContribution);
  bind(BentoFormatKeybinding).toSelf().inSingletonScope();
  bind(KeybindingContribution).toService(BentoFormatKeybinding);
  bind(BentoPreferenceDefaults).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoPreferenceDefaults);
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
  bind(BentoFluencyContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoFluencyContribution);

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
  // Verde e vermelho dentro do editor nos arquivos da lista (sem abrir antes e depois lado a lado).
  bind(BentoChangedLinesContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoChangedLinesContribution);

  // Cada comando do Claude numa aba de terminal (saída ao vivo) + "Fechar todos os terminais".
  bind(BentoCommandMirrorContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoCommandMirrorContribution);
  bind(CommandContribution).toService(BentoCommandMirrorContribution);
  bind(TabBarToolbarContribution).toService(BentoCommandMirrorContribution);
  // Painel "Comandos": histórico dos comandos da aba, com a saída gravada (some ao fechar a aba).
  bind(BentoCommandHistoryContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoCommandHistoryContribution);
  bind(CommandContribution).toService(BentoCommandHistoryContribution);
  bind(TabBarToolbarContribution).toService(BentoCommandHistoryContribution);

  bind(BentoTerminalCommandRunner).toSelf().inSingletonScope();
  bind(BentoBottomTerminal).toSelf().inSingletonScope();
  bind(BentoWorkbenchContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoWorkbenchContribution);

  bindBentoMarkdown(bind);
  bindBentoPdf(bind);
  bindBentoImage(bind);
});
