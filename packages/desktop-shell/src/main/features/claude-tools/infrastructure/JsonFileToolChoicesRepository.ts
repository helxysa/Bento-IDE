import { type ClaudeToolChoicesRepository } from '@bento/core-domain';
import { writeJsonAtomically } from '../../../shared/jsonFile';
import { objectOf, readJsonObject } from './claudeConfigFiles';

/** `claude-tools.json` (0600): por raiz de projeto, o que foi desligado. O resto é herdado. */
export class JsonFileToolChoicesRepository implements ClaudeToolChoicesRepository {
  private queue: Promise<unknown> = Promise.resolve();

  public constructor(private readonly file: string) {}

  public async readOff(projectRoot: string): Promise<ReadonlySet<string>> {
    const value = objectOf((await readJsonObject(this.file))?.['off'])[projectRoot];
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  }

  public setEnabled(projectRoot: string, key: string, enabled: boolean): Promise<void> {
    const run = this.queue.then(async () => {
      const off = new Set(await this.readOff(projectRoot));
      if (enabled) {
        off.delete(key);
      } else {
        off.add(key);
      }
      const all = objectOf((await readJsonObject(this.file))?.['off']);
      await writeJsonAtomically(this.file, { version: 1, off: { ...all, [projectRoot]: [...off].sort() } });
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}
