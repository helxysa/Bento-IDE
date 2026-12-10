import { GitBranch } from 'lucide-react';

/** Segmento colorido no estilo da barra de status do tmux. */
function Segment(props: { readonly className: string; readonly children: React.ReactNode; readonly title?: string | undefined }) {
  return (
    <span title={props.title} className={`flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2.5 ${props.className}`}>
      {props.children}
    </span>
  );
}

export interface ReviewStatusLineProps {
  readonly branchName: string | null;
}

/** Barra superior no estilo da status line do tmux: nome da tela e a branch revisada. */
export function ReviewStatusLine({ branchName }: ReviewStatusLineProps) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1.5 text-[11px]">
      <Segment className="bg-violet-300/80 font-medium text-zinc-900">Review</Segment>
      {branchName ? (
        <Segment className="bg-white/[0.06] text-zinc-300" title="Branch">
          <GitBranch size={11} strokeWidth={1.6} />
          <span className="max-w-[240px] truncate">{branchName}</span>
        </Segment>
      ) : null}
    </div>
  );
}
