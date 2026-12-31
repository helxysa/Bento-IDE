import { describe, expect, it } from 'vitest';
import { type WebContentsView } from 'electron';
import { IdeViewActions } from './IdeViewActions';

class Views extends IdeViewActions {
  protected readonly views = new Map<string, WebContentsView>();
  protected activeTabId: string | null = 't1';
  protected covered = false;
  protected activeView(): WebContentsView | null {
    return null;
  }
  public load(tabId: string): string[] {
    const scripts: string[] = [];
    this.views.set(tabId, { webContents: { isDestroyed: () => false, executeJavaScript: async (script: string) => void scripts.push(script) } } as unknown as WebContentsView);
    this.replayClaude(tabId);
    return scripts;
  }
}

describe('cor da aba na view', () => {
  it('guarda sem view e repõe quando ela carrega (hibernada voltando), com ou sem CLI', async () => {
    const views = new Views();
    await views.setAccent('t1', 'rgba(1,2,3,0.7)');
    const first = views.load('t1');
    expect(first.join()).toContain('--bento-accent');
    expect(first.join()).toContain('rgba(1,2,3,0.7)');
    expect(views.load('t1').join()).toContain('rgba(1,2,3,0.7)');
  });

  it('view aberta recebe na hora', async () => {
    const views = new Views();
    const scripts = views.load('t1');
    await views.setAccent('t1', 'red');
    expect(scripts.join()).toContain('"red"');
  });
});
