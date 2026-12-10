import {
  type ClaudeAccountProfile,
  type ClaudeAccountSnapshot
} from '../domain/ClaudeAccountProfile';

export type ClaudeAccountDto = ClaudeAccountSnapshot;

export interface ClaudeAccountsOverviewDto {
  readonly accounts: ReadonlyArray<ClaudeAccountDto>;
  readonly workspaceDefaults: Readonly<Record<string, string>>;
}

export function toClaudeAccountDto(profile: ClaudeAccountProfile): ClaudeAccountDto {
  return profile.toSnapshot();
}
