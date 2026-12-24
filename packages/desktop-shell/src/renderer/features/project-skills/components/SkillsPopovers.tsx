import { SkillButton } from './SkillButton';

const POPOVER = 'absolute right-0 top-full z-50 mt-1 w-[22rem] rounded-md border border-white/[0.14] bg-[#181a1f] p-2.5 text-[11px] shadow-2xl';

export interface SkillsOfferProps {
  /** Faltam só estas num projeto que já tem alguma; vazio = projeto sem nenhuma. */
  readonly newSkills: ReadonlyArray<string>;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onInstall: () => void;
  readonly onLater: () => void;
  readonly onNever: () => void;
}

/** Pergunta ao abrir um projeto sem as skills do Bento (ou com skill nova no catálogo): uma vez por sessão, "Nunca" fica gravado no projeto. */
export function SkillsOffer({ newSkills, busy, error, onInstall, onLater, onNever }: SkillsOfferProps) {
  return (
    <div role="alertdialog" aria-label="Skills do Bento" data-testid="skills-offer" className={POPOVER}>
      <p className="text-zinc-200">{newSkills.length > 0 ? `Skills novas do Bento para este projeto: ${newSkills.join(', ')}.` : 'Este projeto ainda não tem as skills do Bento.'}</p>
      <p className="mt-1 text-zinc-500">Ficam em .claude/skills, fora do git, e ensinam o Claude a usar abas, quadro, navegador, editor e ambiente do Bento sem gastar tokens descobrindo.</p>
      {error ? <p role="alert" className="mt-1 text-rose-300">{error}</p> : null}
      <div className="mt-2.5 flex justify-end gap-2">
        <SkillButton tone="quiet" testId="skills-offer-never" disabled={busy} onClick={onNever}>
          Nunca neste projeto
        </SkillButton>
        <SkillButton testId="skills-offer-later" disabled={busy} onClick={onLater}>
          Agora não
        </SkillButton>
        <SkillButton tone="primary" testId="skills-offer-install" disabled={busy} onClick={onInstall}>
          Instalar
        </SkillButton>
      </div>
    </div>
  );
}

export interface ReopenClaudeOfferProps {
  readonly onReopen: () => void;
  readonly onDismiss: () => void;
}

/** Depois de instalar ou atualizar: o Claude já aberto só enxerga a skill nova ao reabrir (`--resume`). */
export function ReopenClaudeOffer({ onReopen, onDismiss }: ReopenClaudeOfferProps) {
  return (
    <div role="alertdialog" aria-label="Reabrir o Claude" data-testid="skills-reopen-offer" className={POPOVER}>
      <p className="text-zinc-200">Skills do Bento prontas neste projeto.</p>
      <p className="mt-1 text-zinc-500">O Claude aberto nesta aba passa a vê-las depois de reabrir.</p>
      <div className="mt-2.5 flex justify-end gap-2">
        <SkillButton testId="skills-reopen-dismiss" onClick={onDismiss}>
          Agora não
        </SkillButton>
        <SkillButton tone="primary" testId="skills-reopen-claude" onClick={onReopen}>
          Reabrir o Claude (mantém a conversa)
        </SkillButton>
      </div>
    </div>
  );
}
