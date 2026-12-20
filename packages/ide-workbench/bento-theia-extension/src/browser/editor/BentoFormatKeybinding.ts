import { type KeybindingContribution, type KeybindingRegistry } from '@theia/core/lib/browser/keybinding';
import { injectable } from '@theia/core/shared/inversify';
import { FORMAT_DOCUMENT_KEYBINDING } from './formatKeybinding.js';

@injectable()
export class BentoFormatKeybinding implements KeybindingContribution {
  public registerKeybindings(keybindings: KeybindingRegistry): void {
    keybindings.registerKeybinding({ ...FORMAT_DOCUMENT_KEYBINDING });
  }
}
