import { type AgentWorkspaceDto } from '@bento/core-domain';
import { agentOfCard, type OverlayShape } from '../board/agentBoardScene';
import { AgentNode } from './AgentNode';

/** Rolagem e zoom do Excalidraw: o overlay acompanha o canvas. */
export interface BoardViewport {
  readonly scrollX: number;
  readonly scrollY: number;
  readonly zoom: number;
}

export interface AgentBoardOverlayProps {
  readonly shapes: ReadonlyArray<OverlayShape>;
  readonly viewport: BoardViewport;
  readonly workspace: AgentWorkspaceDto | null;
  readonly now: number;
}

const noop = (): void => undefined;

function ShapeContent({ shape, workspace, now }: { readonly shape: OverlayShape; readonly workspace: AgentWorkspaceDto | null; readonly now: number }) {
  if (shape.kind === 'label') {
    const project = workspace?.projects.find((item) => item.projectId === shape.ref);
    return project ? <span className="block truncate text-zinc-500">{project.projectName}</span> : null;
  }
  const agent = agentOfCard(workspace, shape.ref);
  // O clique vem do canvas (`onPointerUp`); o overlay não recebe ponteiro.
  return agent ? <AgentNode agent={agent} now={now} onSelect={noop} /> : null;
}

/**
 * Desenha, por cima dos retângulos invisíveis do Bento, o cartão da lista da Central e o nome do
 * projeto na fonte do app. Não recebe ponteiro: arrastar, selecionar e clicar continuam no Excalidraw.
 */
export function AgentBoardOverlay({ shapes, viewport, workspace, now }: AgentBoardOverlayProps) {
  const layer = {
    transform: `scale(${viewport.zoom}) translate(${viewport.scrollX}px, ${viewport.scrollY}px)`,
    transformOrigin: '0 0'
  };
  return (
    <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" data-testid="agent-board-overlay">
      <div className="bento-agent-card absolute left-0 top-0" style={layer}>
        {shapes.map((shape) => (
          <div
            key={shape.id}
            data-testid={`board-shape-${shape.ref}`}
            className="absolute flex items-center *:h-full *:w-full"
            style={{
              left: shape.x,
              top: shape.y,
              width: shape.width,
              height: shape.height,
              transform: shape.angle ? `rotate(${shape.angle}rad)` : undefined
            }}
          >
            <ShapeContent shape={shape} workspace={workspace} now={now} />
          </div>
        ))}
      </div>
    </div>
  );
}
