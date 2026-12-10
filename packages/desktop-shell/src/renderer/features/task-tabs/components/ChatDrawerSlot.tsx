import { type ReactNode } from 'react';

export interface ChatDrawerSlotProps {
  /** true = chat escondido (modo terminal), mas continua montado: conversa e estado ficam intactos. */
  readonly hidden: boolean;
  readonly children: ReactNode;
}

export function ChatDrawerSlot({ hidden, children }: ChatDrawerSlotProps) {
  return <div className={hidden ? 'hidden' : 'contents'}>{children}</div>;
}
