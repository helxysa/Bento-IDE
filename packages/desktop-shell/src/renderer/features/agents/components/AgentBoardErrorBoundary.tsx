import { Component, type ReactNode } from 'react';

interface AgentBoardErrorBoundaryState {
  readonly message: string | null;
}

/** Erro dentro do Excalidraw fica só no lugar do quadro; o resto da janela continua de pé. */
export class AgentBoardErrorBoundary extends Component<{ readonly children: ReactNode }, AgentBoardErrorBoundaryState> {
  public override state: AgentBoardErrorBoundaryState = { message: null };

  public static getDerivedStateFromError(error: unknown): AgentBoardErrorBoundaryState {
    return { message: error instanceof Error ? error.message : 'Erro desconhecido.' };
  }

  public override render(): ReactNode {
    if (this.state.message === null) {
      return this.props.children;
    }
    return (
      <p role="alert" data-testid="agent-board-error" className="p-3 text-rose-300">
        Não deu para abrir o quadro: {this.state.message}
      </p>
    );
  }
}
