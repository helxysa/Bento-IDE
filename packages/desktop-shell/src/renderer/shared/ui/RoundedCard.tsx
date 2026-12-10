import { type ReactNode } from 'react';

export interface RoundedCardProps {
  readonly children: ReactNode;
  readonly selected?: boolean;
  readonly className?: string;
  readonly testId?: string;
}

export function RoundedCard({
  children,
  selected = false,
  className = '',
  testId
}: RoundedCardProps) {
  const borderClass = selected
    ? 'border-white/[0.16] bg-[#22252d]'
    : 'border-white/[0.07] bg-[#1e2026]/80 hover:border-white/[0.12]';

  return (
    <section
      data-testid={testId}
      className={`rounded-2xl border p-5 transition-colors duration-150 ${borderClass} ${className}`}
    >
      {children}
    </section>
  );
}
