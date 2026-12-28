import { type ClaudeToolKind } from '../domain/ClaudeTools';

export interface ClaudeToolDto {
  readonly kind: ClaudeToolKind;
  readonly name: string;
  readonly enabled: boolean;
}

export interface ClaudeToolsDto {
  readonly items: ReadonlyArray<ClaudeToolDto>;
  readonly warnings: ReadonlyArray<string>;
  /** O Claude aberto na aba ainda não tem as extensões de agora. */
  readonly claudeOutdated: boolean;
}
