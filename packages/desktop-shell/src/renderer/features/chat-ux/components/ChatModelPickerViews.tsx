import { type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CLAUDE_EFFORT_LEVELS,
  type ClaudeEffortLevel,
  type ClaudeModelId,
  type ClaudeModelOption
} from '@bento/core-domain';

export const EFFORT_LABELS: Readonly<Record<ClaudeEffortLevel, string>> = {
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
  xhigh: 'Extra alto',
  max: 'Máximo'
};

const ROW =
  'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-200 transition-colors hover:bg-white/[0.08]';

export function MenuDivider() {
  return <div className="my-1 border-t border-white/[0.07]" />;
}

export function NavRow(props: {
  readonly label: string;
  readonly value?: string;
  readonly testId: string;
  readonly onClick: () => void;
}) {
  return (
    <button type="button" role="menuitem" data-testid={props.testId} onClick={props.onClick} className={`${ROW} text-xs`}>
      <span>{props.label}</span>
      <span className="flex items-center gap-1 text-zinc-500">
        {props.value ? <span>{props.value}</span> : null}
        <ChevronRight size={12} />
      </span>
    </button>
  );
}

export function SubmenuHeader(props: { readonly title: string; readonly onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onBack}
      data-testid="chat-model-submenu-back"
      className="flex w-full cursor-pointer items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium text-zinc-400 hover:text-zinc-100"
    >
      <ChevronLeft size={12} />
      {props.title}
    </button>
  );
}

export function ModelRow(props: {
  readonly model: ClaudeModelOption;
  readonly selected: boolean;
  readonly onSelect: (id: ClaudeModelId) => void;
}): ReactNode {
  const { model, selected, onSelect } = props;
  return (
    <button
      key={model.id}
      type="button"
      role="menuitem"
      data-testid={`chat-model-option-${model.id}`}
      onClick={() => onSelect(model.id)}
      className={`${ROW} items-start`}
    >
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          {model.label}
          {model.requiresCredits ? (
            <span
              data-testid={`chat-model-credits-${model.id}`}
              className="rounded-full border border-white/[0.12] bg-white/[0.06] px-1.5 text-[9px] font-normal text-zinc-400"
            >
              Requer créditos de uso
            </span>
          ) : null}
        </span>
        {model.description ? (
          <span className="block text-[11px] font-normal text-zinc-500">{model.description}</span>
        ) : null}
      </span>
      {selected ? <Check size={13} className="mt-0.5 shrink-0 text-sky-400" /> : null}
    </button>
  );
}

export function EffortView(props: {
  readonly active: ClaudeEffortLevel;
  readonly onSelect: (level: ClaudeEffortLevel) => void;
}) {
  return (
    <>
      {CLAUDE_EFFORT_LEVELS.map((level) => (
        <button
          key={level}
          type="button"
          role="menuitem"
          data-testid={`chat-effort-option-${level}`}
          onClick={() => props.onSelect(level)}
          className={`${ROW} text-xs`}
        >
          <span>{EFFORT_LABELS[level]}</span>
          {level === props.active ? <Check size={13} className="text-sky-400" /> : null}
        </button>
      ))}
    </>
  );
}
