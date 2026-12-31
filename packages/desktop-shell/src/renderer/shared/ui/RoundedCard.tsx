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
    ? 'border-white/[0.16] bg-controle'
    : 'border-white/[0.07] bg-controle/80 hover:border-white/[0.12]';

  return (
    <section
      data-testid={testId}
      className={`rounded-2xl border p-5 ${borderClass} ${className}`}
    >
      {children}
    </section>
  );
}
