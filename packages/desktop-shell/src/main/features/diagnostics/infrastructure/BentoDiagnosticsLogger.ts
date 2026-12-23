import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  type DiagnosticLogEntry,
  type DiagnosticLogLevel
} from '../../../../shared/contracts/diagnostics-ipc';

const MAX_RETAINED_ENTRIES = 600;
const SENSITIVE_KEY_PATTERN = /(api[_-]?key|token|secret|authorization|password)/i;

function redactText(raw: string): string {
  return raw
    .replace(/sk-ant-[a-zA-Z0-9_-]+/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, 'Bearer [REDACTED]');
}

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return '[TRUNCATED]';
  }
  if (typeof value === 'string') {
    return redactText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (value !== null && typeof value === 'object') {
    const safe: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      safe[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? '[REDACTED]'
        : redactValue(item, depth + 1);
    }
    return safe;
  }
  return value;
}

export interface LogInput {
  readonly scope: string;
  readonly event: string;
  readonly message: string;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly error?: unknown;
  readonly stack?: string;
}

export class BentoDiagnosticsLogger {
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(public readonly logFilePath: string) {}

  public info(input: LogInput): void {
    this.enqueue('info', input);
  }

  public warn(input: LogInput): void {
    this.enqueue('warn', input);
  }

  public error(input: LogInput): void {
    this.enqueue('error', input);
  }

  /** Marca de tempo: só o passo e a duração (nada de caminho ou conteúdo, R18). */
  public timing(event: string, ms: number): void {
    const rounded = Math.max(0, Math.round(ms));
    this.enqueue('info', { scope: 'timing', event, message: `${event}: ${rounded} ms`, details: { ms: rounded } });
  }

  public async flush(): Promise<void> {
    await this.writeQueue;
  }

  public async readEntries(): Promise<ReadonlyArray<DiagnosticLogEntry>> {
    await this.writeQueue;
    try {
      const raw = await fs.readFile(this.logFilePath, 'utf-8');
      const entries: DiagnosticLogEntry[] = [];
      for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.length === 0) {
          continue;
        }
        try {
          entries.push(JSON.parse(trimmed) as DiagnosticLogEntry);
        } catch {
          // ignore malformed line
        }
      }
      return entries.slice(-MAX_RETAINED_ENTRIES).reverse();
    } catch {
      return [];
    }
  }

  public async clear(): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(path.dirname(this.logFilePath), { recursive: true, mode: 0o700 });
      await fs.writeFile(this.logFilePath, '', { encoding: 'utf-8', mode: 0o600 });
    });
    await this.writeQueue;
  }

  private enqueue(level: DiagnosticLogLevel, input: LogInput): void {
    const rawStack =
      input.stack ?? (input.error instanceof Error ? input.error.stack : undefined);
    const entry: DiagnosticLogEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level,
      scope: input.scope,
      event: input.event,
      message: redactText(input.message),
      ...(input.details
        ? { details: redactValue(input.details) as Readonly<Record<string, unknown>> }
        : {}),
      ...(rawStack ? { stack: redactText(rawStack) } : {})
    };

    this.writeQueue = this.writeQueue
      .then(async () => {
        await fs.mkdir(path.dirname(this.logFilePath), { recursive: true, mode: 0o700 });
        await fs.appendFile(this.logFilePath, `${JSON.stringify(entry)}\n`, {
          encoding: 'utf-8',
          mode: 0o600
        });
      })
      .catch(() => undefined);
  }
}
