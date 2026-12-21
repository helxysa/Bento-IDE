import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ensureRecordingsFolder } from '../../recordings';
import { CHECK_TOOL, checkCode, type FlowCheck, hasVerification } from './flowChecks';
import { type FlowRecorder, type RecordedStep } from './FlowRecorder';
import { type FlowRunner, type FlowRunResult } from './FlowRunner';

const FLOWS_RELATIVE_DIR = path.join('.bento', 'fluxos');
const EXTENSION = '.flow.js';

const UNVERIFIED = 'Fluxo sem asserção: ok só quer dizer que nenhum passo deu erro. Salve de novo com checks.';

export interface FlowSaveInput {
  readonly workspaceDirectory: string;
  readonly name: string;
  readonly drop: ReadonlyArray<number>;
  readonly checks: ReadonlyArray<FlowCheck>;
}

export interface FlowStoreDeps {
  readonly recorder: FlowRecorder;
  readonly runner: FlowRunner;
  /** Endpoint CDP do navegador da aba (sobe o navegador se preciso) e mostra a aba Navegador. */
  readonly endpointFor: (tabId: string) => Promise<string>;
}

/** Texto do arquivo: cabeçalho e um `// passo N · ferramenta` antes do código de cada passo. */
export function flowSource(name: string, steps: ReadonlyArray<RecordedStep>, date = new Date()): string {
  const header = [
    `// Fluxo "${name}", gravado pelo Bento em ${date.toISOString().slice(0, 10)} a partir do bento-browser.`,
    '// Repita com run_saved_flow. Cada passo recebe `page` e `expect` (Playwright); pode editar à vontade.',
    ''
  ];
  return [...header, ...steps.flatMap((step, index) => [`// passo ${index + 1} · ${step.tool}`, step.code, ''])].join('\n');
}

/** Fluxos salvos em `<aba>/.bento/fluxos` (o `.bento` é ignorado pelo git). */
export class FlowStore {
  public constructor(private readonly deps: FlowStoreDeps) {}

  public preview(tabId: string): ReadonlyArray<RecordedStep> {
    return this.deps.recorder.recorded(tabId);
  }

  public async save(tabId: string, input: FlowSaveInput): Promise<{ file: string; steps: number; verified: boolean }> {
    const recorded = this.deps.recorder.recorded(tabId).filter((_step, index) => !input.drop.includes(index + 1));
    if (recorded.length === 0) {
      throw new Error('Nenhum passo do bento-browser para salvar desde o último save_flow.');
    }
    const steps = [...recorded, ...input.checks.map((check) => ({ tool: CHECK_TOOL, code: checkCode(check) }))];
    const source = flowSource(input.name, steps);
    const dir = await this.folder(input.workspaceDirectory);
    await fs.writeFile(path.join(dir, `${input.name}${EXTENSION}`), source, { mode: 0o600 });
    this.deps.recorder.clear(tabId);
    return { file: path.join(FLOWS_RELATIVE_DIR, `${input.name}${EXTENSION}`), steps: steps.length, verified: hasVerification(source) };
  }

  public async list(workspaceDirectory: string): Promise<string[]> {
    const names = await fs.readdir(path.join(workspaceDirectory, FLOWS_RELATIVE_DIR)).catch(() => [] as string[]);
    return names.filter((item) => item.endsWith(EXTENSION)).map((item) => item.slice(0, -EXTENSION.length)).sort();
  }

  public async run(tabId: string, workspaceDirectory: string, name: string): Promise<FlowRunResult> {
    const flowFile = path.join(workspaceDirectory, FLOWS_RELATIVE_DIR, `${name}${EXTENSION}`);
    if (!(await fs.stat(flowFile).catch(() => null))?.isFile()) {
      throw new Error(`Fluxo "${name}" não existe. Salve com save_flow ou veja os salvos com run_saved_flow sem name.`);
    }
    const recordings = await ensureRecordingsFolder(workspaceDirectory);
    const screenshotFile = path.join(recordings, `${name}-falha.png`);
    const result = await this.deps.runner.run({ endpoint: await this.deps.endpointFor(tabId), flowFile, screenshotFile });
    const shown = result.screenshot ? { ...result, screenshot: path.relative(workspaceDirectory, result.screenshot) } : result;
    // Sem asserção, "ok" não prova que o fluxo chegou onde devia (a página pode mudar sem erro).
    return result.ok && !hasVerification(await fs.readFile(flowFile, 'utf8')) ? { ...shown, warning: UNVERIFIED } : shown;
  }

  private async folder(workspaceDirectory: string): Promise<string> {
    // Garante o `.bento/.gitignore` (mesma pasta das gravações) antes de gravar o fluxo.
    await ensureRecordingsFolder(workspaceDirectory);
    const dir = path.join(workspaceDirectory, FLOWS_RELATIVE_DIR);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    return dir;
  }
}
