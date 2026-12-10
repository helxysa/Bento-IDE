export interface BranchInfo {
  readonly name: string;
  readonly isCurrent: boolean;
  /** Existe apenas no remoto (ainda não há branch local com esse nome). */
  readonly isRemoteOnly: boolean;
}

export interface GitBranchGateway {
  /** Lista todas as branches do repositório; pasta sem git/commits retorna lista vazia. */
  listBranches(projectPath: string): Promise<ReadonlyArray<BranchInfo>>;
}
