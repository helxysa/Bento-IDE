import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import { type ClaudeModelId, type ClaudeModelOption } from '@bento/core-domain';
import { ClaudeBrandIcon } from '../../../shared/ui';
import { setChatEffort, useChatEffort } from '../hooks/chatEffortStore';
import {
  EFFORT_LABELS,
  EffortView,
  MenuDivider,
  ModelRow,
  NavRow,
  SubmenuHeader
} from './ChatModelPickerViews';

export interface ChatModelPickerPopoverProps {
  readonly models: ReadonlyArray<ClaudeModelOption>;
  readonly activeModel: ClaudeModelId;
  readonly onSelectModel: (model: ClaudeModelId) => void;
  readonly onViewUsage: () => void;
}

export function ChatModelPickerPopover({
  models,
  activeModel,
  onSelectModel,
  onViewUsage
}: ChatModelPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'main' | 'effort' | 'more'>('main');
  const effort = useChatEffort();
  const featured = models.filter((model) => model.featured);
  const others = models.filter((model) => !model.featured);
  const choose = (id: ClaudeModelId) => {
    onSelectModel(id);
    setOpen(false);
  };
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeLabel = models.find((m) => m.id === activeModel)?.label ?? activeModel;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setView('main');
          setOpen((prev) => !prev);
        }}
        data-testid="chat-model-picker-button"
        className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-zinc-100"
      >
        <ClaudeBrandIcon size={13} />
        <span className="max-w-[160px] truncate">{activeLabel}</span>
        <ChevronDown size={11} strokeWidth={1.6} className="text-zinc-500" />
      </button>

      {open ? (
        <div
          role="menu"
          data-testid="chat-model-picker-popover"
          className="absolute bottom-8 left-0 z-50 w-72 overflow-hidden rounded-xl border border-white/[0.1] bg-[#22252d] p-1 shadow-2xl"
        >
          {view === 'effort' ? (
            <>
              <SubmenuHeader title="Esforço" onBack={() => setView('main')} />
              <EffortView
                active={effort}
                onSelect={(level) => {
                  setChatEffort(level);
                  setView('main');
                }}
              />
            </>
          ) : view === 'more' ? (
            <>
              <SubmenuHeader title="Mais modelos" onBack={() => setView('main')} />
              <div className="max-h-56 overflow-y-auto">
                {others.map((model) => (
                  <ModelRow key={model.id} model={model} selected={model.id === activeModel} onSelect={choose} />
                ))}
              </div>
            </>
          ) : (
            <>
              {featured.map((model) => (
                <ModelRow key={model.id} model={model} selected={model.id === activeModel} onSelect={choose} />
              ))}
              <MenuDivider />
              <NavRow
                label="Esforço"
                value={EFFORT_LABELS[effort]}
                testId="chat-effort-row"
                onClick={() => setView('effort')}
              />
              {others.length > 0 ? (
                <NavRow label="Mais modelos" testId="chat-more-models-row" onClick={() => setView('more')} />
              ) : null}
              <MenuDivider />
              <button
                type="button"
                role="menuitem"
                data-testid="chat-view-usage-button"
                onClick={() => {
                  setOpen(false);
                  onViewUsage();
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-zinc-100"
              >
                <span className="flex items-center gap-2">
                  <Gauge size={13} strokeWidth={1.6} className="text-zinc-400" />
                  <span>View Usage</span>
                </span>
                <span className="font-mono text-[10px] text-zinc-500">/usage</span>
              </button>
              <p className="px-2.5 pb-1.5 pt-1 text-[10px] leading-snug text-zinc-500">
                O Fable está incluído nos planos Max e Ultra, e disponível no Pro com créditos de uso.
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
