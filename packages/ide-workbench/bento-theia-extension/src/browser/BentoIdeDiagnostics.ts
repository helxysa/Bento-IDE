import { inject, injectable } from '@theia/core/shared/inversify';
import URI from '@theia/core/lib/common/uri';
import { ProblemManager } from '@theia/markers/lib/browser/problem/problem-manager';

const MAX_DIAGNOSTICS = 500;
const SEVERITIES = ['error', 'warning', 'information', 'hint'] as const;

/** Problemas (erros/avisos) do IDE, já no formato que o MCP devolve. */
@injectable()
export class BentoIdeDiagnostics {
  @inject(ProblemManager)
  private readonly problems: ProblemManager;

  public list() {
    return this.problems
      .findMarkers({})
      .filter((marker) => marker.uri.startsWith('file:'))
      .slice(0, MAX_DIAGNOSTICS)
      .map((marker) => ({
        path: new URI(marker.uri).path.fsPath(),
        severity: SEVERITIES[(marker.data.severity ?? 1) - 1] ?? 'error',
        message: marker.data.message,
        line: marker.data.range.start.line + 1,
        column: marker.data.range.start.character + 1,
        ...(marker.data.source ? { source: marker.data.source } : {}),
        ...(marker.data.code !== undefined ? { code: marker.data.code } : {})
      }));
  }
}
