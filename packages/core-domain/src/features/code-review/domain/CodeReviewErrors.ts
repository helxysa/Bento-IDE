import { DomainError } from '../../../shared';

export class FileNotInDiffSummaryError extends DomainError {
  public constructor(relativePath: string) {
    super(
      'FILE_NOT_IN_DIFF_SUMMARY',
      `Arquivo "${relativePath}" não faz parte do resumo de alterações atual.`
    );
  }
}
