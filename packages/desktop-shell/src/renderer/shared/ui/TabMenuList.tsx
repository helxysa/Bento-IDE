import { useState } from 'react';
import { MAX_TAB_TAG_LENGTH } from '@bento/core-domain';
import { Check, X } from 'lucide-react';
import { FOCUS_RING } from './hitArea';
import { addTabTag, MAX_TAGS, removeTabTag, tabTags } from './tabTags';

export interface TabMenuListProps {
  readonly tag: string | undefined;
  readonly onRename: () => void;
  readonly onSetTag: (tag: string | null) => void;
}

const ITEM = `flex h-7 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-zinc-200 hover:bg-white/[0.07] ${FOCUS_RING}`;

function NewTagField({ onSetTag }: Pick<TabMenuListProps, 'onSetTag'>) {
  const [draft, setDraft] = useState('');
  const [refused, setRefused] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const tag = addTabTag(draft);
        setRefused(!tag);
        if (tag) {
          onSetTag(tag);
        }
      }}
      className="border-t border-white/[0.08] pt-1"
    >
      <input
        aria-label="Nova tag"
        data-testid="new-tab-tag"
        placeholder="Nova tag (Enter)"
        value={draft}
        // Folga para os `[]` e `:` que a limpeza tira.
        maxLength={MAX_TAB_TAG_LENGTH + 2}
        onChange={(event) => setDraft(event.target.value)}
        className="h-7 w-full rounded-md border border-white/[0.08] bg-[#181a1f] px-2 text-zinc-100 outline-none focus:border-violet-400/60"
      />
      {refused ? <p role="alert" className="px-2 py-1 text-rose-300">{`Até ${MAX_TAB_TAG_LENGTH} letras e ${MAX_TAGS} tags.`}</p> : null}
    </form>
  );
}

/** Conteúdo do menu da aba: renomear, escolher, tirar, criar e apagar tags. */
export function TabMenuList({ tag, onRename, onSetTag }: TabMenuListProps) {
  const [tags, setTags] = useState(tabTags);
  return (
    <>
      <button type="button" role="menuitem" autoFocus data-testid="tab-menu-rename" onClick={onRename} className={ITEM}>Renomear</button>
      <div role="group" aria-label="Tag" className="border-t border-white/[0.08] py-1">
        {tags.map((item) => (
          <div key={item} className="flex items-center">
            <button type="button" role="menuitemradio" aria-checked={item === tag} data-testid={`tab-tag-option-${item}`} onClick={() => onSetTag(item === tag ? null : item)} className={ITEM}>
              <span className="flex-1 truncate">{item}</span>
              {item === tag ? <Check size={12} strokeWidth={1.6} /> : null}
            </button>
            <button type="button" aria-label={`Apagar a tag ${item}`} title="Apagar do cadastro (as abas continuam com ela)" onClick={() => { removeTabTag(item); setTags(tabTags()); }} className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-500 hover:text-zinc-100 ${FOCUS_RING}`}>
              <X size={12} strokeWidth={1.6} />
            </button>
          </div>
        ))}
        {tag ? <button type="button" role="menuitem" data-testid="tab-tag-none" onClick={() => onSetTag(null)} className={`${ITEM} text-zinc-400`}>Sem tag</button> : null}
      </div>
      <NewTagField onSetTag={onSetTag} />
    </>
  );
}
