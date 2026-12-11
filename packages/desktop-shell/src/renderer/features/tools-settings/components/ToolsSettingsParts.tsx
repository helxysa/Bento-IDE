import { type ReactNode } from 'react';

export function ToolBlock({
  title,
  description,
  tools,
  control
}: {
  readonly title: string;
  readonly description: string;
  readonly tools?: ReadonlyArray<string>;
  readonly control: ReactNode;
}) {
  return (
    <section className="rounded-md border border-white/[0.08] bg-[#1b1d23] px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[12px] font-medium text-zinc-100">{title}</h3>
        {control}
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">{description}</p>
      {tools ? (
        <p className="mt-2 rounded-md bg-black/20 px-2 py-1.5 font-mono text-[10.5px] leading-relaxed text-zinc-500">
          {tools.join('  ')}
        </p>
      ) : null}
    </section>
  );
}
