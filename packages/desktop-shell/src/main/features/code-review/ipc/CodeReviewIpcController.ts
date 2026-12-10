import { z } from 'zod';
import {
  type ApplyFileReviewDecisionUseCase,
  type BuildTurnDiffSummaryUseCase
} from '@bento/core-domain';
import { CODE_REVIEW_IPC_CHANNELS } from '../../../../shared/contracts/code-review-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { registerIpcHandler } from '../../../shared/ipcRespond';

const UNEXPECTED_MESSAGE = 'Erro inesperado ao processar Code Review.';

const directorySchema = z.object({ workspaceDirectory: z.string().min(1) });
const fileActionSchema = z.object({
  workspaceDirectory: z.string().min(1),
  relativePath: z.string().min(1)
});

export interface CodeReviewIpcControllerDeps {
  readonly buildSummary: BuildTurnDiffSummaryUseCase;
  readonly applyDecision: ApplyFileReviewDecisionUseCase;
}

export class CodeReviewIpcController {
  public constructor(private readonly deps: CodeReviewIpcControllerDeps) {}

  public register(): void {
    this.registerHandler(CODE_REVIEW_IPC_CHANNELS.GET_SUMMARY, async (payload) => {
      const parsed = directorySchema.parse(payload);
      const summary = await this.deps.buildSummary.execute(
        parsed.workspaceDirectory,
        parsed.workspaceDirectory
      );
      return { ok: true, data: summary };
    });

    this.registerHandler(CODE_REVIEW_IPC_CHANNELS.GET_FILE_DIFF, async (payload) => {
      const parsed = fileActionSchema.parse(payload);
      const detail = await this.deps.buildSummary.getFileDetail(
        parsed.workspaceDirectory,
        parsed.relativePath
      );
      return { ok: true, data: detail };
    });

    this.registerHandler(CODE_REVIEW_IPC_CHANNELS.ACCEPT_FILE, async (payload) => {
      const parsed = fileActionSchema.parse(payload);
      const summary = await this.deps.applyDecision.execute({
        summaryId: parsed.workspaceDirectory,
        workspaceDirectory: parsed.workspaceDirectory,
        action: 'accept',
        relativePath: parsed.relativePath
      });
      return { ok: true, data: summary };
    });

    this.registerHandler(CODE_REVIEW_IPC_CHANNELS.REJECT_FILE, async (payload) => {
      const parsed = fileActionSchema.parse(payload);
      const summary = await this.deps.applyDecision.execute({
        summaryId: parsed.workspaceDirectory,
        workspaceDirectory: parsed.workspaceDirectory,
        action: 'reject',
        relativePath: parsed.relativePath
      });
      return { ok: true, data: summary };
    });

    this.registerHandler(CODE_REVIEW_IPC_CHANNELS.ACCEPT_ALL, async (payload) => {
      const parsed = directorySchema.parse(payload);
      const summary = await this.deps.applyDecision.execute({
        summaryId: parsed.workspaceDirectory,
        workspaceDirectory: parsed.workspaceDirectory,
        action: 'accept_all'
      });
      return { ok: true, data: summary };
    });
  }

  private registerHandler<T>(channel: string, handler: (payload: unknown) => Promise<IpcResponse<T>>): void {
    registerIpcHandler(channel, handler, { fallbackMessage: UNEXPECTED_MESSAGE });
  }
}
