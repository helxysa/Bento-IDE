import { Check, X } from 'lucide-react';
import { FOCUS_RING } from '../../../shared/ui';
import { type CodeReviewControllerState } from '../hooks/useCodeReviewController';
import { touchOrderLabels } from '../model/touchOrder';
import { IconAction } from './ReviewActions';

function baseName(path: string): string {
  return path.split('/').pop() ?? path;
}

export interface ReviewFileListProps {
  readonly controller: CodeReviewControllerState;
  readonly activeFile: string | null;
}

/**
 * Aba lateral do modal: arquivos na ordem em que o Claude os tocou (número ao lado); os de origem
 * desconhecida vêm no fim, sem número. A linha inteira abre o diff; ✕/✓ não abrem o arquivo.
 */
export function ReviewFileList({ controller, activeFile }: ReviewFileListProps) {
  const files = controller.summary?.files ?? [];
  const labels = touchOrderLabels(files);
  return (
    <ul role="tablist" aria-label="Arquivos alterados, na ordem em que o Claude os tocou" className="w-64 shrink-0 space-y-0.5 overflow-y-auto border-r border-white/[0.08] p-1">
      {files.map((file, position) => {
        const label = labels[position];
        const open = () => void controller.selectFile(file.relativePath);
        return (
          <li
            key={file.relativePath}
            onClick={open}
            className={`flex cursor-pointer items-center gap-2 rounded-md py-1 pl-1.5 pr-1 ${file.relativePath === activeFile ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'}`}
          >
            <span
              className="w-4 shrink-0 text-right text-zinc-600"
              title={label?.order ? `${label.order}º arquivo que o Claude tocou` : 'Mudado fora do Claude (ou antes do registro)'}
            >
              {label?.order ?? '·'}
            </span>
            <button
              type="button"
              role="tab"
              aria-selected={file.relativePath === activeFile}
              title={file.relativePath}
              data-testid={`diff-sidebar-file-${file.relativePath}`}
              onClick={(event) => {
                event.stopPropagation();
                open();
              }}
              className={`min-w-0 flex-1 cursor-pointer truncate rounded-sm text-left text-zinc-300 hover:text-zinc-100 ${FOCUS_RING}`}
            >
              {baseName(file.relativePath)}
              {label?.repeated ? <span className="ml-1 text-zinc-600" title={`Tocado ${label.repeated} vezes`}>×{label.repeated}</span> : null}
            </button>
            <span className="shrink-0 text-emerald-300/70">+{file.additions}</span>
            <span className="shrink-0 text-rose-300/70">−{file.deletions}</span>
            <span className="flex shrink-0 items-center gap-2" onClick={(event) => event.stopPropagation()}>
              <IconAction label="Rejeitar" testId={`diff-reject-${file.relativePath}`} className="text-rose-300/70" onClick={() => void controller.rejectFile(file.relativePath)}>
                <X size={12} strokeWidth={1.6} />
              </IconAction>
              <IconAction label="Aceitar" testId={`diff-accept-${file.relativePath}`} className="text-emerald-300/70" onClick={() => void controller.acceptFile(file.relativePath)}>
                <Check size={12} strokeWidth={1.6} />
              </IconAction>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
