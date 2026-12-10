import { X } from 'lucide-react';

export interface IconCloseButtonProps {
  readonly label: string;
  readonly onClick: () => void;
  readonly size?: 'sm' | 'md';
  readonly testId?: string;
}

export function IconCloseButton({
  label,
  onClick,
  size = 'md',
  testId
}: IconCloseButtonProps) {
  const sizeClass = size === 'sm' ? 'h-5 w-5' : 'h-7 w-7';
  const iconSize = size === 'sm' ? 12 : 14;

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-rose-500/15 hover:text-rose-300 focus:outline-none focus:ring-1 focus:ring-rose-400/40 ${sizeClass}`}
    >
      <X size={iconSize} strokeWidth={1.7} />
    </button>
  );
}
