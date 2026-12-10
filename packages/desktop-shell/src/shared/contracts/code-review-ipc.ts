import {
  type FileDiffDetail,
  type TurnDiffSummarySnapshot
} from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const CODE_REVIEW_IPC_CHANNELS = {
  GET_SUMMARY: 'bento:code-review:get-summary',
  GET_FILE_DIFF: 'bento:code-review:get-file-diff',
  ACCEPT_FILE: 'bento:code-review:accept-file',
  REJECT_FILE: 'bento:code-review:reject-file',
  ACCEPT_ALL: 'bento:code-review:accept-all'
} as const;

export interface CodeReviewBridgeApi {
  getSummary(workspaceDirectory: string): Promise<IpcResponse<TurnDiffSummarySnapshot>>;
  getFileDiff(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<IpcResponse<FileDiffDetail | null>>;
  acceptFile(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<IpcResponse<TurnDiffSummarySnapshot>>;
  rejectFile(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<IpcResponse<TurnDiffSummarySnapshot>>;
  acceptAll(workspaceDirectory: string): Promise<IpcResponse<TurnDiffSummarySnapshot>>;
}
