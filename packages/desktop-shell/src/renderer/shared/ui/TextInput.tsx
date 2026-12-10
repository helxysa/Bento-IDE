import { type InputHTMLAttributes } from 'react';

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly error?: string | null;
}

export function TextInput({
  id,
  label,
  error,
  className = '',
  ...rest
}: TextInputProps) {
  const borderClass = error
    ? 'border-rose-400/60 focus:border-rose-400 focus:ring-rose-400/20'
    : 'border-white/[0.1] focus:border-sky-400/60 focus:ring-sky-400/15';

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-zinc-400">
        {label}
      </label>
      <input
        id={id}
        className={`w-full rounded-xl border bg-[#16181d] px-3.5 py-2 text-sm text-zinc-100 outline-none transition-all placeholder:text-zinc-500 focus:ring-2 ${borderClass} ${className}`}
        {...rest}
      />
      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
