/** Chave liga/desliga pequena do system-design (`h-4 w-7`), sem texto ao lado. */
export function SwitchToggle({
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
