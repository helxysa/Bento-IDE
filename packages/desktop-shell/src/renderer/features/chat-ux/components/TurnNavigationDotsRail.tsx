import { useState } from 'react';
import { type ChatTurn } from '../hooks/useBentoChatController';

export interface TurnNavigationDotsRailProps {
  readonly turns: ReadonlyArray<ChatTurn>;
  readonly activeTurnId: string | null;
  readonly onSelectTurn: (turnId: string) => void;
}

const PREVIEW_MAX_CHARS = 70;

function summarizePrompt(prompt: string): string {
  const flat = prompt.replace(/\s+/g, ' ').trim();
  if (flat.length <= PREVIEW_MAX_CHARS) {
    return flat;
  }
  return `${flat.slice(0, PREVIEW_MAX_CHARS).trimEnd()}…`;
}

export function TurnNavigationDotsRail({
  turns,
  activeTurnId,
  onSelectTurn
}: TurnNavigationDotsRailProps) {
  // Uma única dica por vez: a do ponto sob o mouse (ou com foco de teclado), nunca duas empilhadas.
  const [tipTurnId, setTipTurnId] = useState<string | null>(null);
  if (turns.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label="Navegação por turnos"
      data-testid="turn-dots-rail"
      className="absolute left-1 top-1/2 z-20 flex max-h-[80%] -translate-y-1/2 flex-col items-center overflow-visible"
    >
      {turns.map((turn) => {
        const isActive = turn.id === activeTurnId;
        const summary = summarizePrompt(turn.prompt);
        return (
          <div
            key={turn.id}
            className="relative"
            onMouseEnter={() => setTipTurnId(turn.id)}
            onMouseLeave={() => setTipTurnId((current) => (current === turn.id ? null : current))}
          >
            <button
              type="button"
              aria-label={`Ir para etapa ${turn.index}: ${summary}`}
              aria-current={isActive ? 'step' : undefined}
              data-testid={`turn-dot-${turn.index}`}
              onClick={() => onSelectTurn(turn.id)}
              onFocus={(event) => {
                if (event.currentTarget.matches(':focus-visible')) {
                  setTipTurnId(turn.id);
                }
              }}
              onBlur={() => setTipTurnId((current) => (current === turn.id ? null : current))}
              className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-1 focus-visible:ring-zinc-400"
            >
              <span
                className={`block rounded-full transition-colors ${
                  isActive
                    ? 'h-1.5 w-1.5 bg-zinc-100'
                    : 'h-1 w-1 bg-zinc-600 hover:bg-zinc-300'
                }`}
              />
            </button>
            {tipTurnId === turn.id ? (
              <div
                role="tooltip"
                data-testid={`turn-dot-tip-${turn.index}`}
                className="pointer-events-none absolute left-full top-1/2 z-30 ml-1.5 w-52 -translate-y-1/2 rounded-md border border-white/[0.08] bg-[#22252d] px-2.5 py-1.5 text-left shadow-lg"
              >
                <p className="text-[10px] text-zinc-500">Etapa {turn.index}</p>
                <p className="mt-0.5 break-words text-[11px] leading-snug text-zinc-200">{summary}</p>
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
