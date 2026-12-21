import { type ReactNode } from 'react';
import { type McpToolGroup } from './mcpToolCatalog';

function toolCount(groups: ReadonlyArray<McpToolGroup>): number {
  return groups.reduce((total, group) => total + group.tools.length, 0);
}

/** Lista das ferramentas de um servidor, por grupo, com o que cada uma faz. */
function ToolList({ groups }: { readonly groups: ReadonlyArray<McpToolGroup> }) {
  return (
    <details className="group/tools mt-2 rounded-md bg-black/20">
      <summary className="cursor-pointer list-none px-2 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-100">
        <span className="inline-block w-3 text-violet-300 group-open/tools:rotate-90">▸</span>
        Ver as {toolCount(groups)} ferramentas
      </summary>
      <div className="space-y-2.5 px-2 pb-2">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1 text-[10.5px] uppercase tracking-wide text-zinc-500">{group.title}</p>
            <ul className="space-y-0.5">
              {group.tools.map((tool) => (
                <li key={tool.name} data-testid={`mcp-tool-${tool.name}`} className="flex items-baseline gap-2 text-[11px]">
                  <code className="shrink-0 font-mono text-[10.5px] text-zinc-200">{tool.name}</code>
                  <span className="min-w-0 text-zinc-400">{tool.summary}</span>
                  {tool.freeCode ? (
                    <span title="Executa código livre na página; o Claude pede aprovação" className="shrink-0 bg-amber-300/15 px-1 text-[10px] text-amber-200">
                      código livre
                    </span>
                  ) : null}
                  {tool.composite ? (
                    <span title="Faz várias etapas numa chamada só" className="shrink-0 bg-violet-300/15 px-1 text-[10px] text-violet-200">
                      várias etapas
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

export function ToolBlock({
  title,
  description,
  groups,
  control
}: {
  readonly title: string;
  readonly description: string;
  readonly groups?: ReadonlyArray<McpToolGroup>;
  readonly control: ReactNode;
}) {
  return (
    <section className="rounded-md border border-white/[0.08] bg-[#1b1d23] px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[12px] font-medium text-zinc-100">{title}</h3>
        {control}
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">{description}</p>
      {groups ? <ToolList groups={groups} /> : null}
    </section>
  );
}
