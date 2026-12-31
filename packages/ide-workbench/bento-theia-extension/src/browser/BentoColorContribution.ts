import { type ColorContribution } from '@theia/core/lib/browser/color-application-contribution';
import { type ColorRegistry } from '@theia/core/lib/browser/color-registry';
import { injectable } from '@theia/core/shared/inversify';

const DARK_SURFACE_COLORS: ReadonlyArray<readonly [string, string]> = [
  ['editor.background', '#151619'],
  ['editor.foreground', '#e4e4e7'],
  ['editorGutter.background', '#151619'],
  ['editorGroupHeader.tabsBackground', '#101113'],
  ['editorGroupHeader.tabsBorder', '#222327'],
  ['tab.activeBackground', '#151619'],
  ['tab.activeForeground', '#f4f4f5'],
  ['tab.inactiveBackground', '#101113'],
  ['tab.inactiveForeground', '#a1a1aa'],
  ['tab.border', '#222327'],
  ['sideBar.background', '#151619'],
  ['sideBar.foreground', '#d4d4d8'],
  ['sideBar.border', '#222327'],
  ['sideBarSectionHeader.background', '#1a1b1f'],
  ['sideBarSectionHeader.foreground', '#e4e4e7'],
  ['activityBar.background', '#101113'],
  ['activityBar.foreground', '#e4e4e7'],
  ['activityBar.inactiveForeground', '#71717a'],
  ['activityBar.border', '#222327'],
  ['panel.background', '#151619'],
  ['panel.border', '#222327'],
  ['statusBar.background', '#101113'],
  ['statusBar.foreground', '#a1a1aa'],
  ['statusBar.noFolderBackground', '#101113'],
  ['statusBar.border', '#222327'],
  ['list.hoverBackground', '#1f2024'],
  ['list.activeSelectionBackground', '#26272c'],
  ['list.activeSelectionForeground', '#f4f4f5'],
  ['list.inactiveSelectionBackground', '#1c1d21'],
  ['input.background', '#1a1b1f'],
  ['input.foreground', '#f4f4f5'],
  ['input.border', '#222327'],
  ['dropdown.background', '#1a1b1f'],
  ['dropdown.foreground', '#f4f4f5'],
  ['menu.background', '#1a1b1f'],
  ['menu.foreground', '#e4e4e7'],
  ['terminal.background', '#151619'],
  ['terminal.foreground', '#e4e4e7']
];

@injectable()
export class BentoColorContribution implements ColorContribution {
  public registerColors(colors: ColorRegistry): void {
    colors.register(
      ...DARK_SURFACE_COLORS.map(([id, dark]) => ({
        id,
        defaults: { dark },
        description: `Bento IDE dark charcoal override for ${id}`
      }))
    );
  }
}
