/** Scripts injetados na view do Theia: o estado fica pendente em `window` se o frontend ainda carrega. */

export function openFileScript(detail: unknown): string {
  return `(() => {
      const detail = ${JSON.stringify(detail)};
      if (!window.__bentoOpenReady) {
        (window.__bentoPendingOpen = window.__bentoPendingOpen || []).push(detail);
      }
      window.dispatchEvent(new CustomEvent('bento:open-file', { detail }));
    })()`;
}

export function claudeTerminalScript(request: unknown): string {
  return `(() => {
      const detail = ${JSON.stringify(request)};
      window.__bentoClaudeTerminalState = detail;
      window.dispatchEvent(new CustomEvent('bento:claude-terminal', { detail }));
    })()`;
}

export function openBrowserScript(auto: boolean): string {
  const pending = auto ? "window.__bentoPendingBrowser ||= 'auto'" : "window.__bentoPendingBrowser = 'manual'";
  return `${pending}; window.dispatchEvent(new CustomEvent('bento:open-browser', { detail: { auto: ${auto} } }))`;
}

export function runCommandScript(command: string, execute: boolean): string {
  return `window.dispatchEvent(new CustomEvent('bento:run-command', { detail: ${JSON.stringify({ command, execute })} }))`;
}
