import { type ColorContribution } from '@theia/core/lib/browser/color-application-contribution';
import { type ColorRegistry } from '@theia/core/lib/browser/color-registry';
import { injectable } from '@theia/core/shared/inversify';

const DARK_SURFACE_COLORS: ReadonlyArray<readonly [string, string]> = [
  ['editor.background', '#181a1f'],
  ['editor.foreground', '#e4e4e7'],
  ['editorGutter.background', '#181a1f'],
  ['editorGroupHeader.tabsBackground', '#1b1d23'],
  ['editorGroupHeader.tabsBorder', '#272a33'],
  ['tab.activeBackground', '#181a1f'],
  ['tab.activeForeground', '#f4f4f5'],
  ['tab.inactiveBackground', '#1b1d23'],
  ['tab.inactiveForeground', '#a1a1aa'],
  ['tab.border', '#272a33'],
  ['sideBar.background', '#1b1d23'],
  ['sideBar.foreground', '#d4d4d8'],
  ['sideBar.border', '#272a33'],
  ['sideBarSectionHeader.background', '#1e2026'],
  ['sideBarSectionHeader.foreground', '#e4e4e7'],
  ['activityBar.background', '#181a1f'],
  ['activityBar.foreground', '#e4e4e7'],
  ['activityBar.inactiveForeground', '#71717a'],
  ['activityBar.border', '#272a33'],
  ['panel.background', '#181a1f'],
  ['panel.border', '#272a33'],
  ['statusBar.background', '#1b1d23'],
  ['statusBar.foreground', '#a1a1aa'],
  ['statusBar.noFolderBackground', '#1b1d23'],
  ['statusBar.border', '#272a33'],
  ['list.hoverBackground', '#252831'],
  ['list.activeSelectionBackground', '#2b303c'],
  ['list.activeSelectionForeground', '#f4f4f5'],
  ['list.inactiveSelectionBackground', '#23262f'],
  ['input.background', '#22252d'],
  ['input.foreground', '#f4f4f5'],
  ['input.border', '#2f333e'],
  ['dropdown.background', '#22252d'],
  ['dropdown.foreground', '#f4f4f5'],
  ['menu.background', '#22252d'],
  ['menu.foreground', '#e4e4e7'],
  ['terminal.background', '#181a1f'],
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
