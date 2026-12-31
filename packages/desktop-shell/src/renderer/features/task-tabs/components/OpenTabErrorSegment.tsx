import { IconCloseButton } from '../../../shared/ui';

export interface OpenTabErrorSegmentProps {
  readonly message: string;
  readonly onClose: () => void;
}

/** Aba que não abriu: o motivo fica na barra porque a área de baixo é coberta pela view do Theia. */
export function OpenTabErrorSegment({ message, onClose }: OpenTabErrorSegmentProps) {
  const text = `A aba não abriu: ${message}`;
  return (
    <div
      role="alert"
      data-testid="open-tab-error"
      title={text}
      className="mr-auto flex min-w-[140px] max-w-[420px] items-center gap-2 border-r border-white/[0.08] pl-3 pr-1.5 text-[11px] font-medium text-rose-300"
    >
      <span className="truncate">{text}</span>
      <IconCloseButton label="Fechar aviso" size="sm" onClick={onClose} />
    </div>
  );
}
