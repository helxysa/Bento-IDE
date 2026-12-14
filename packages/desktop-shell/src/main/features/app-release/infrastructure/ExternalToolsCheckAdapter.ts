/** Como achar cada programa de fora que o Bento usa e não vem dentro do executável. */
export interface ExternalToolsProbe {
  readonly hasTmux: () => Promise<boolean>;
  readonly findClaude: () => Promise<string | null>;
  readonly findChromium: () => Promise<string | null>;
}

export interface MissingTool {
  readonly name: string;
  readonly install: string;
}

const TMUX: MissingTool = { name: 'tmux (/usr/bin/tmux)', install: 'sudo apt install tmux' };
const CLAUDE: MissingTool = { name: 'Claude Code (claude)', install: 'curl -fsSL https://claude.ai/install.sh | bash' };
const CHROMIUM: MissingTool = { name: 'Chromium do Playwright', install: 'npx playwright install chromium' };

/** Confere, na abertura, o que falta na máquina para o Bento funcionar inteiro. */
export class ExternalToolsCheckAdapter {
  public constructor(private readonly probe: ExternalToolsProbe) {}

  public async findMissing(): Promise<MissingTool[]> {
    const [tmux, claude, chromium] = await Promise.all([
      this.probe.hasTmux(),
      this.probe.findClaude(),
      this.probe.findChromium()
    ]);
    return [tmux ? null : TMUX, claude ? null : CLAUDE, chromium ? null : CHROMIUM].filter(
      (tool): tool is MissingTool => tool !== null
    );
  }
}

/** Texto do aviso: um programa por linha, com o comando para instalar. */
export function describeMissingTools(tools: ReadonlyArray<MissingTool>): string {
  return tools.map((tool) => `• ${tool.name}: ${tool.install}`).join('\n');
}
