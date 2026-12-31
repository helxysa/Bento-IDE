import { useRef, useState } from 'react';
import { MAX_TAB_TITLE_LENGTH } from '@bento/core-domain';
import { tabNameKey } from './tabNameKey';

export interface TabNameInputProps {
  readonly initial: string;
  readonly label: string;
  readonly testId: string;
  readonly className: string;
  readonly placeholder?: string | undefined;
  /** `false`: sair do campo não faz nada (criar aba só com Enter). */
  readonly confirmOnBlur?: boolean;
  /** null = cancelado. Chamado uma vez só. */
  readonly onDone: (value: string | null) => void;
}

export function TabNameInput({ initial, label, testId, className, placeholder, confirmOnBlur = true, onDone }: TabNameInputProps) {
  const [draft, setDraft] = useState(initial);
  // Enter/Esc já fecham; o blur que vem quando o campo some não pode confirmar de novo (nem desfazer o Esc).
  const closed = useRef(false);
  const done = (value: string | null) => {
    if (!closed.current) {
      closed.current = true;
      onDone(value);
    }
  };
  return (
    <input
      autoFocus
      aria-label={label}
      data-testid={testId}
      value={draft}
      placeholder={placeholder}
      maxLength={MAX_TAB_TITLE_LENGTH}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => (confirmOnBlur ? done(draft) : undefined)}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        // Sem isto Enter/Espaço selecionariam a aba e Alt+número, Alt+T e Ctrl+J agiriam nas abas.
        event.stopPropagation();
        const action = tabNameKey(event.key, event.nativeEvent.isComposing);
        if (action) {
          done(action === 'confirm' ? draft : null);
        }
      }}
      className={className}
    />
  );
}
