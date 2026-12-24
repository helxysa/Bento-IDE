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
