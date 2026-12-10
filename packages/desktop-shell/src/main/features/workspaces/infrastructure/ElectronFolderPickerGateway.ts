import { BrowserWindow, dialog } from 'electron';
import { type FolderPickerGateway, type PickFolderOptions } from '@bento/core-domain';

export class ElectronFolderPickerGateway implements FolderPickerGateway {
  public async pickFolder(overrides: PickFolderOptions = {}): Promise<string | null> {
    const focusedWindow = BrowserWindow.getFocusedWindow();
    const options = {
      title: overrides.title ?? 'Selecionar pasta do projeto',
      buttonLabel: overrides.buttonLabel ?? 'Vincular pasta',
      ...(overrides.defaultPath ? { defaultPath: overrides.defaultPath } : {}),
      properties: ['openDirectory'] as ('openDirectory')[]
    };

    const result = focusedWindow
      ? await dialog.showOpenDialog(focusedWindow, options)
      : await dialog.showOpenDialog(options);

    if (result.canceled) {
      return null;
    }

    return result.filePaths[0] ?? null;
  }
}
