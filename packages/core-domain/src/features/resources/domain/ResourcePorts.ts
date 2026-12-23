/** Uma pasta de trabalho do projeto: a raiz, uma worktree git ou uma pasta de ambiente com vários repositórios. */
export interface EnvironmentInfo {
  readonly directory: string;
  readonly branchName: string | null;
  readonly dirty: boolean;
  readonly isRoot: boolean;
}

export interface ProjectInventory {
  /** Pasta vinculada ao projeto (mãe das worktrees). */
  readonly projectRoot: string;
  readonly environments: ReadonlyArray<EnvironmentInfo>;
}

export interface EnvironmentInventoryGateway {
  /** Ambientes do projeto da pasta `workspaceDirectory`, incluindo as pastas das abas abertas. */
  inventory(workspaceDirectory: string, tabDirectories: ReadonlyArray<string>): Promise<ProjectInventory>;
}

export interface DiskUsageRequest {
  readonly directory: string;
  /** Pastas de dentro que pertencem a outro ambiente (ex.: `<raiz>/worktrees`). */
  readonly exclude: ReadonlyArray<string>;
}

export interface DiskUsageGateway {
  /** Bytes em disco, sem seguir links; null enquanto ainda está sendo calculado. */
  sizesOf(requests: ReadonlyArray<DiskUsageRequest>): Promise<ReadonlyMap<string, number | null>>;
}

export interface TabProcesses {
  readonly tabId: string;
  /** Sessão-base da aba: o terminal; `_claude` e `_cmd<n>` saem dela. */
  readonly tabSessionName: string;
}

/** RAM (bytes) de cada parte da aba; cada processo conta uma vez só. */
export interface TabMemoryParts {
  /** Claude e tudo que ele roda (MCPs inclusos). */
  readonly claude: number;
  /** Navegador headless da aba. */
  readonly browser: number;
  /** Terminais que espelham os comandos do Claude (`_cmd`), e quantos são. */
  readonly commandTerminals: number;
  readonly commandTerminalCount: number;
  /** Terminal comum da aba. */
  readonly terminal: number;
}

export interface TabMemory extends TabMemoryParts {
  readonly total: number;
}

export interface TabMemoryGateway {
  /** RAM dos processos de cada aba, por parte: sessões tmux e navegador da aba. */
  memoryOfTabs(tabs: ReadonlyArray<TabProcesses>): Promise<ReadonlyMap<string, TabMemory>>;
}

export interface ContainerInfo {
  readonly name: string;
  readonly image: string;
  readonly state: string;
  readonly health: string | null;
  readonly startedAt: string | null;
  readonly restartCount: number;
  readonly ports: ReadonlyArray<string>;
  readonly composeProject: string | null;
  readonly service: string | null;
  /** `com.docker.compose.project.working_dir`: a pasta de onde o compose subiu. */
  readonly workingDir: string | null;
  readonly volumes: ReadonlyArray<string>;
  readonly cpuPercent: number | null;
  readonly memoryBytes: number | null;
}

export interface VolumeInfo {
  readonly name: string;
  readonly composeProject: string | null;
  readonly sizeBytes: number | null;
  /** Usado por algum container (rodando ou parado). */
  readonly inUse: boolean;
}

export interface ImageInfo {
  readonly reference: string;
  readonly sizeBytes: number | null;
}

export type DockerSnapshot =
  | { readonly available: false }
  | {
      readonly available: true;
      readonly containers: ReadonlyArray<ContainerInfo>;
      readonly volumes: ReadonlyArray<VolumeInfo>;
      readonly images: ReadonlyArray<ImageInfo>;
    };

export interface DockerGateway {
  /** Só leitura: nunca muda container, volume ou imagem. */
  snapshot(): Promise<DockerSnapshot>;
}

/** Ações da tela Recursos: ligar/desligar o mesmo container (sem remover) e apagar volume. */
export interface DockerControlGateway {
  start(container: string): Promise<void>;
  stop(container: string): Promise<void>;
  removeVolume(volume: string): Promise<void>;
}

export interface DockerWatch {
  stop(): void;
}

export interface DockerEventsGateway {
  /** `docker events` enquanto observado: `onChange` a cada container ou volume criado, removido, ligado ou desligado. */
  watch(onChange: () => void): DockerWatch;
}

export interface WorktreeRemovalGateway {
  /** `git worktree remove` (com `--force` só se pedido) de cada repositório da pasta; nunca apaga a branch. */
  remove(directory: string, options: { readonly force: boolean }): Promise<void>;
}

/** Pasta existe? Para saber se a worktree de origem de um container ainda está no disco. */
export type DirectoryExists = (directory: string) => Promise<boolean>;
