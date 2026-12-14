import fs from 'node:fs/promises';
import path from 'node:path';
import { buildTouchHookCommand, singleQuote, tabLogKey, TOUCH_TOOLS } from './FileTouchLogAdapter';

const SCRIPT_FILE = 'bash-claims-hook.sh';
const MAX_ENTRIES = 2000;

/**
 * Hook `PostToolUse` do Bash: grava a pasta atual e os caminhos citados no comando (no máximo 64),
 * nunca o comando. Relativo vira absoluto pela pasta atual. Só caminho que existe (ou cuja pasta
 * existe, para arquivo apagado), e nada com `://` ou `@`: URL com senha e token não entram.
 * Sai sempre com 0 e sem saída.
 */
export const BASH_CLAIMS_SCRIPT = `umask 077
log="$1"
json=$(cat)
field() { printf '%s' "$json" | grep -o -E "\\"$1\\" *: *\\"([^\\"\\\\\\\\]|\\\\\\\\.)*\\"" | head -n 1 | sed -E 's/^[^:]*: *"//; s/"$//'; }
cwd=$(field cwd)
[ -n "$cwd" ] || exit 0
now=$(date +%s%3N)
{
  printf '%s\\t%s\\n' "$now" "$cwd"
  field command | sed -E 's/\\\\[nt]/ /g; s/\\\\"/ /g' | tr -s ' \\t;|&<>()=\`"'"'"'' '\\n' | grep '/' | grep -v -E '://|@' | head -n 64 |
    while IFS= read -r p; do
      case "$p" in /*) ;; *) p="$cwd/$p" ;; esac
      { [ -e "$p" ] || [ -d "$(dirname -- "$p")" ]; } && printf '%s\\t%s\\n' "$now" "$p"
    done
} >> "$log"
exit 0
`;

interface CachedClaims {
  offset: number;
  readonly firstSeen: Map<string, number>;
}

/**
 * O que é da aba fora da pasta dela: caminhos que o Claude da aba gravou (Write/Edit) ou citou num
 * comando (Bash, incluindo a pasta atual). Separado do registro da Revisão, que é limpo a cada
 * diff vazio; este só some com a aba. Lido de forma incremental (só o que chegou desde a última vez).
 */
export class TabClaimsLogAdapter {
  private readonly cache = new Map<string, CachedClaims>();

  public constructor(private readonly baseDir: string) {}

  public claimsPath(workspaceDirectory: string): string {
    return path.join(this.baseDir, `${tabLogKey(workspaceDirectory)}.claims.log`);
  }

  /** Entradas do `PostToolUse` para o `--settings` do Claude da aba (grava o script 0700). */
  public async hookEntries(workspaceDirectory: string): Promise<ReadonlyArray<Record<string, unknown>>> {
    await fs.mkdir(this.baseDir, { recursive: true, mode: 0o700 });
    const script = path.join(this.baseDir, SCRIPT_FILE);
    await fs.writeFile(script, BASH_CLAIMS_SCRIPT, { mode: 0o700 });
    const log = this.claimsPath(workspaceDirectory);
    return [
      { matcher: TOUCH_TOOLS, hooks: [{ type: 'command', command: buildTouchHookCommand(log), timeout: 5 }] },
      { matcher: 'Bash', hooks: [{ type: 'command', command: `sh ${singleQuote(script)} ${singleQuote(log)}`, timeout: 5 }] }
    ];
  }

  /** Caminho absoluto → primeira vez (ms) em que a aba o citou. */
  public async read(workspaceDirectory: string): Promise<ReadonlyMap<string, number>> {
    const file = this.claimsPath(workspaceDirectory);
    const size = (await fs.stat(file).catch(() => null))?.size ?? 0;
    let cached = this.cache.get(file);
    if (!cached || size < cached.offset) {
      cached = { offset: 0, firstSeen: new Map() };
      this.cache.set(file, cached);
    }
    if (size > cached.offset) {
      const handle = await fs.open(file, 'r');
      try {
        const buffer = Buffer.alloc(size - cached.offset);
        await handle.read(buffer, 0, buffer.length, cached.offset);
        const text = buffer.toString('utf-8');
        const complete = text.lastIndexOf('\n') + 1;
        cached.offset += Buffer.byteLength(text.slice(0, complete));
        addEntries(cached.firstSeen, text.slice(0, complete));
      } finally {
        await handle.close();
      }
    }
    return cached.firstSeen;
  }

  /** Na abertura do app: apaga o registro de aba que não existe mais (fechada com o app aberto ou não). */
  public async pruneExcept(workspaceDirectories: ReadonlyArray<string>): Promise<number> {
    const keep = new Set(workspaceDirectories.map((directory) => path.basename(this.claimsPath(directory))));
    const names = await fs.readdir(this.baseDir).catch(() => []);
    const orphans = names.filter((name) => name.endsWith('.claims.log') && !keep.has(name));
    await Promise.all(orphans.map((name) => fs.rm(path.join(this.baseDir, name), { force: true })));
    return orphans.length;
  }
}

function addEntries(firstSeen: Map<string, number>, text: string): void {
  for (const line of text.split('\n')) {
    const [rawTime, rawPath] = line.split('\t');
    const time = Number(rawTime);
    if (!rawPath || !path.isAbsolute(rawPath) || !Number.isFinite(time) || firstSeen.size >= MAX_ENTRIES) {
      continue;
    }
    const absolute = path.normalize(rawPath);
    firstSeen.set(absolute, Math.min(firstSeen.get(absolute) ?? time, time));
  }
}
