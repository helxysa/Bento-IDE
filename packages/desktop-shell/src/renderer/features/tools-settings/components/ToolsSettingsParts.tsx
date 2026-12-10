import { type ReactNode } from 'react';

export function ToolSwitch({
  label,
  checked,
  disabled,
  onChange
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-default disabled:opacity-50 ${
        checked ? 'border-violet-300/50 bg-violet-400/70' : 'border-white/[0.12] bg-white/[0.06]'
      }`}
    >
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full bg-zinc-100 transition-transform ${checked ? 'translate-x-3.5' : 'translate-x-0.5'}`}
      />
    </button>
  );
}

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
