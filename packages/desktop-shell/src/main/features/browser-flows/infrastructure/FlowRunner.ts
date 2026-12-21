import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { FLOW_RUNNER_SCRIPT } from './flowRunnerScript';

const RUN_TIMEOUT_MS = 120_000;

const resultSchema = z.object({
  ok: z.boolean(),
  steps: z.number(),
  failedStep: z.number().optional(),
  tool: z.string().optional(),
  error: z.string().optional(),
  url: z.string().optional(),
  screenshot: z.string().nullable().optional(),
  ms: z.number().optional(),
  warning: z.string().optional()
});

export type FlowRunResult = z.infer<typeof resultSchema>;

export interface FlowRunnerDeps {
  /** Pasta do Bento onde o script do executor é gravado (0700). */
  readonly runtimeDirectory: string;
  /** `playwright-core` fora do `app.asar`. */
  readonly playwrightCorePath: string;
  /** `playwright/test` (o `expect` dos passos de asserção), fora do `app.asar`. */
  readonly playwrightTestPath: string;
  readonly node: { readonly command: string; readonly env: Readonly<Record<string, string>> };
}

export interface FlowRunInput {
  readonly endpoint: string;
  readonly flowFile: string;
  readonly screenshotFile: string;
  readonly stepTimeoutMs?: number;
}

/** Repete um fluxo salvo no navegador da aba, sem IA: só o resultado volta. */
export class FlowRunner {
  private script: Promise<string> | null = null;

  public constructor(private readonly deps: FlowRunnerDeps) {}

  public async run(input: FlowRunInput): Promise<FlowRunResult> {
    const script = await this.ensureScript();
    const args = [script, this.deps.playwrightCorePath, this.deps.playwrightTestPath, input.endpoint, input.flowFile, input.screenshotFile, String(input.stepTimeoutMs ?? 15_000)];
    const stdout = await new Promise<string>((resolve) => {
      execFile(this.deps.node.command, args, { env: { ...process.env, ...this.deps.node.env }, timeout: RUN_TIMEOUT_MS }, (_error, out) => resolve(String(out)));
    });
    const line = stdout.trim().split('\n').pop() ?? '';
    try {
      return resultSchema.parse(JSON.parse(line));
    } catch {
      return { ok: false, steps: 0, error: 'O fluxo não terminou (tempo esgotado ou navegador fechado).' };
    }
  }

  private ensureScript(): Promise<string> {
    this.script ??= (async () => {
      await fs.mkdir(this.deps.runtimeDirectory, { recursive: true, mode: 0o700 });
      const file = path.join(this.deps.runtimeDirectory, 'flow-runner.cjs');
      await fs.writeFile(file, FLOW_RUNNER_SCRIPT, { mode: 0o600 });
      return file;
    })();
    return this.script;
  }
}
