import { type LeftoverChoice } from '../../task-tabs';
import { type RelaunchRecipe } from './RelaunchRecipe';

/** O "Tirar da lista" do painel. */
export interface RecipeForgetter {
  remove(id: string): Promise<void>;
}

/** Ligar e reiniciar, como o painel os chama. */
export interface ServerStarter {
  start(id: string): Promise<void>;
  restart(id: string, choice: LeftoverChoice): Promise<void>;
}

export interface RecipeStore extends RecipeForgetter {
  /** Só as que ainda têm a pasta. */
  all(): Promise<ReadonlyArray<RelaunchRecipe>>;
  save(recipes: ReadonlyArray<RelaunchRecipe>): Promise<void>;
}

/** Processos (`pid:início`) que a pessoa já viu no painel ou mandou manter. */
export interface SeenServerStore {
  seen(): Promise<ReadonlySet<string>>;
  mark(keys: ReadonlyArray<string>): Promise<void>;
}

export interface RelaunchStatus {
  readonly alive: boolean;
  readonly exitCode: number | null;
  readonly ports: ReadonlyArray<number>;
}

export interface ServerLauncherGateway {
  /** Encerra a sessão anterior do servidor e sobe de novo. */
  launch(recipe: RelaunchRecipe): Promise<void>;
  status(id: string): Promise<RelaunchStatus>;
  kill(id: string): Promise<void>;
  /** Quem ocupa alguma das portas, ou nulo. */
  busyPort(ports: ReadonlyArray<number>): Promise<string | null>;
}
