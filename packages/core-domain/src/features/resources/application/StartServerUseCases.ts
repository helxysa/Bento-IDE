import { type LeftoverChoice } from '../../task-tabs';
import { type RelaunchRecipe } from '../domain/RelaunchRecipe';
import { type ServerStates } from '../domain/ServerStates';
import { type RecipeStore, type ServerLauncherGateway, type ServerStarter } from '../domain/ServerPorts';
import { type StopResult } from './TabLeftoversUseCases';

export interface StartServerDependencies {
  readonly recipes: RecipeStore;
  readonly launcher: ServerLauncherGateway;
  readonly states: ServerStates;
  readonly stop: { execute(choice: LeftoverChoice): Promise<StopResult> };
  readonly wait: (milliseconds: number) => Promise<void>;
  /** Relógio em milissegundos. */
  readonly now: () => number;
}

const LISTEN_TIMEOUT_MS = 20_000;
const POLL_MS = 500;

/** Liga de novo (ou reinicia) um servidor a partir da receita guardada. */
export class StartServerUseCases implements ServerStarter {
  public constructor(private readonly deps: StartServerDependencies) {}

  public start(id: string): Promise<void> {
    return this.run(id, async () => null);
  }

  /** Só desliga depois de saber que há como ligar. */
  public restart(id: string, choice: LeftoverChoice): Promise<void> {
    return this.run(id, async () => {
      const { expired, failed } = await this.deps.stop.execute(choice);
      if (expired) {
        return 'a lista mudou, tente de novo';
      }
      return failed.length > 0 ? 'não deu para desligar' : null;
    });
  }

  private async run(id: string, before: () => Promise<string | null>): Promise<void> {
    if (!this.deps.states.begin(id)) {
      return;
    }
    try {
      const recipe = (await this.deps.recipes.all()).find((item) => item.id === id);
      if (!recipe) {
        this.deps.states.clear(id);
        return;
      }
      const reason = (await before()) ?? (await this.launch(recipe));
      if (reason) {
        this.deps.states.fail(id, reason);
      } else {
        this.deps.states.clear(id);
      }
    } catch {
      this.deps.states.fail(id, 'não deu para ligar');
    }
  }

  /** Nulo quando o servidor escuta na porta guardada; senão o motivo, sem deixar nada rodando. */
  private async launch(recipe: RelaunchRecipe): Promise<string | null> {
    const busy = await this.deps.launcher.busyPort(recipe.ports);
    if (busy) {
      return `porta ocupada por ${busy}`;
    }
    await this.deps.launcher.launch(recipe);
    const started = this.deps.now();
    let elsewhere = false;
    while (this.deps.now() - started < LISTEN_TIMEOUT_MS) {
      await this.deps.wait(POLL_MS);
      const { alive, exitCode, ports } = await this.deps.launcher.status(recipe.id);
      if (!alive) {
        // A sessão parada fica: é onde a saída dele pode ser lida.
        return `saiu com código ${exitCode ?? '?'}`;
      }
      if (ports.some((port) => recipe.ports.includes(port))) {
        return null;
      }
      elsewhere ||= ports.length > 0;
    }
    return this.giveUp(recipe.id, elsewhere ? 'subiu em outra porta' : 'não escutou em 20 s');
  }

  private async giveUp(id: string, reason: string): Promise<string> {
    await this.deps.launcher.kill(id);
    return reason;
  }
}
