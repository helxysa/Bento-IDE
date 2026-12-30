import { type ClaudeToolDto, type ClaudeToolKind, type ClaudeToolsDto } from '@bento/core-domain';
import { FOCUS_RING, HIT_AREA_SMALL } from '../../../shared/ui';
import { SkillButton } from '../../project-skills';

const GROUPS: ReadonlyArray<readonly [ClaudeToolKind, string]> = [
  ['plugin', 'Plugins'],
  ['skill', 'Skills'],
  ['mcp', 'MCPs']
];

export interface ClaudeToolsPanelProps {
  readonly tools: ClaudeToolsDto | null;
  readonly error: string | null;
  readonly onToggle: (item: ClaudeToolDto) => void;
  readonly onClose: () => void;
  /** Claude aberto no painel da aba: dá para reabrir já, sem esperar ele parar. */
  readonly onReopenClaude: (() => void) | null;
}

function ToolRow({ item, onToggle }: { readonly item: ClaudeToolDto; readonly onToggle: () => void }) {
  return (
    <li data-testid={`claude-tool-${item.kind}-${item.name}`} className="flex items-center gap-3 rounded-md border border-white/[0.08] bg-[#1b1d23] px-3 py-1.5">
      <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-100">{item.name}</span>
      <span className={item.enabled ? 'text-emerald-300/80' : 'text-zinc-500'}>{item.enabled ? 'Ligado' : 'Desligado'}</span>
      <SkillButton testId={`claude-tool-toggle-${item.name}`} onClick={onToggle}>
        {item.enabled ? 'Desligar' : 'Ligar'}
      </SkillButton>
    </li>
  );
}

function ToolGroups({ tools, onToggle }: { readonly tools: ClaudeToolsDto; readonly onToggle: (item: ClaudeToolDto) => void }) {
  return (
    <>
      {GROUPS.map(([kind, title]) => {
        const items = tools.items.filter((item) => item.kind === kind);
        return items.length === 0 ? null : (
          <section key={kind}>
            <h3 className="mb-1 text-zinc-500">{title}</h3>
            <ul className="space-y-1">
              {items.map((item) => (
                <ToolRow key={item.name} item={item} onToggle={() => onToggle(item)} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** Painel "Extensões": o que o Claude das abas deste projeto recebe, com liga e desliga por item. */
export function ClaudeToolsPanel({ tools, error, onToggle, onClose, onReopenClaude }: ClaudeToolsPanelProps) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Extensões do Claude" data-testid="claude-tools-panel" onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div onClick={(event) => event.stopPropagation()} className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] text-[11px] shadow-2xl">
        <header className="flex h-7 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1">
          <span className="flex h-5 shrink-0 items-center rounded-md bg-violet-300 px-2 font-medium text-zinc-900">Extensões</span>
          <span className="min-w-0 flex-1 truncate px-2 text-zinc-300">Plugins, skills e MCPs deste projeto, em todas as abas, contas e worktrees</span>
          <button type="button" aria-label="Fechar Extensões" onClick={onClose} className={`h-5 w-5 shrink-0 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100 ${HIT_AREA_SMALL} ${FOCUS_RING}`}>
            ✕
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {error ? <p role="alert" className="text-rose-300">{error}</p> : null}
          {tools?.warnings.map((warning) => (
            <p key={warning} role="alert" className="text-rose-300">{warning}</p>
          ))}
          {tools && tools.items.length === 0 ? <p className="text-zinc-500">Nada instalado no seu usuário, nas contas ou neste projeto.</p> : null}
          {tools ? <ToolGroups tools={tools} onToggle={onToggle} /> : <p className="text-zinc-500">Lendo…</p>}
        </div>
        {tools?.claudeOutdated ? (
          <footer data-testid="claude-tools-outdated" className="flex shrink-0 items-center gap-2 border-t border-white/[0.08] px-3 py-2">
            <p className="min-w-0 flex-1 text-zinc-400">O Claude desta aba ainda está com as extensões antigas: reabre sozinho, na mesma conversa, quando ficar parado.</p>
            {onReopenClaude ? (
              <SkillButton tone="primary" testId="claude-tools-reopen" onClick={onReopenClaude}>
                Reabrir agora
              </SkillButton>
            ) : null}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
