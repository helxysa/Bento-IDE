import { type ReactNode, useEffect } from 'react';
import { PillButton } from './PillButton';

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  /** Conteúdo entre a descrição e os botões. */
  readonly children?: ReactNode;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Remover',
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
  children
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#1e2026] p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className="text-sm font-semibold text-zinc-100">
          {title}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">{description}</p>
        {children}
        <div className="mt-5 flex items-center justify-end gap-2">
          <PillButton variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </PillButton>
          <PillButton variant="danger" onClick={onConfirm} data-testid="confirm-dialog-submit">
            {confirmLabel}
          </PillButton>
        </div>
      </div>
    </div>
  );
}
