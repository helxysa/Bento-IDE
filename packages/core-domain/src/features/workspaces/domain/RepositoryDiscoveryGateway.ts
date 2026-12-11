export interface DiscoveredRepository {
  /** Caminho relativo à pasta vinculada, com `/`; `.` quando a própria pasta é o repositório. */
  readonly relativePath: string;
  readonly name: string;
  /** null em HEAD destacado ou repositório sem commits. */
  readonly currentBranch: string | null;
}

export interface RepositoryDiscovery {
  /** A pasta vinculada já é (ou está dentro de) um repositório: vale o modo de sempre. */
  readonly insideRepository: boolean;
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  /** A busca parou no limite de pastas: pode haver repositório não listado. */
  readonly truncated: boolean;
}

export interface RepositoryDiscoveryGateway {
  /** Lê do disco a cada chamada; nada é salvo. */
  discover(linkedFolderPath: string): Promise<RepositoryDiscovery>;
}
