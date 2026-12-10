import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type BinaryPathLookupFn = (binaryName: string) => Promise<string | null>;

async function isExecutableFile(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath, fs.constants.X_OK);
    const stats = await fs.stat(filePath);
    return stats.isFile();
  } catch {
    return false;
  }
}

async function whichLookup(binaryName: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('which', [binaryName], { encoding: 'utf-8' });
    const resolved = stdout.trim();
    return resolved.length > 0 ? resolved : null;
  } catch {
    return null;
  }
}

export class ClaudeBinaryResolver {
  public constructor(
    private readonly lookupFn: BinaryPathLookupFn = whichLookup,
    private readonly checkExecutable: (filePath: string) => Promise<boolean> = isExecutableFile
  ) {}

  public async findBinary(binaryName: string): Promise<string | null> {
    const candidates = this.buildCandidates(binaryName);
    const fromPath = await this.lookupFn(binaryName);
    if (fromPath && (await this.checkExecutable(fromPath))) {
      return fromPath;
    }

    for (const candidate of candidates) {
      if (await this.checkExecutable(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  public async findClaudeBinary(): Promise<string | null> {
    return this.findBinary('claude');
  }

  private buildCandidates(binaryName: string): ReadonlyArray<string> {
    if (binaryName !== 'claude') {
      return [];
    }
    const home = os.homedir();
    return [
      path.join(home, '.local', 'bin', 'claude'),
      '/usr/local/bin/claude',
      '/usr/bin/claude'
    ];
  }
}
