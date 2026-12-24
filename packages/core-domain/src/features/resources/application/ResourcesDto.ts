import {
  type ContainerGroup,
  type ContainerSummary,
  type DockerResources,
  type ProjectVolume,
  type ResourceAlert
} from '../domain/ContainerLinking';
import { type ReclaimItem } from '../domain/ReclaimItem';
import { type TabMemoryParts } from '../domain/ResourcePorts';

export interface WorktreeResourceDto {
  readonly directory: string;
  /** Caminho relativo à pasta vinculada (ou o nome da pasta, se estiver fora dela). */
  readonly label: string;
  readonly isRoot: boolean;
  readonly branchName: string | null;
  /** Títulos das abas abertas nesta pasta; vazio = sem aba. */
  readonly tabTitles: ReadonlyArray<string>;
  readonly dirty: boolean;
  readonly diskBytes: number | null;
  readonly memoryBytes: number;
  /** A mesma RAM por parte (soma das abas desta pasta). */
  readonly memoryParts?: TabMemoryParts;
}

export type ContainerResourceDto = ContainerSummary;
export type ContainerGroupDto = ContainerGroup;
export type ResourceAlertDto = ResourceAlert;
export type DockerResourcesDto = DockerResources;
export type ProjectVolumeDto = ProjectVolume;
export type ReclaimItemDto = ReclaimItem;

export interface ProjectResourcesDto {
  readonly generatedAt: string;
  readonly projectRoot: string;
  readonly worktrees: ReadonlyArray<WorktreeResourceDto>;
  /** Soma do disco; null enquanto alguma pasta ainda está sendo medida. */
  readonly diskBytes: number | null;
  readonly memoryBytes: number;
  readonly docker: DockerResourcesDto;
  /** "O que dá para liberar": Seguro, Confira e Em uso, do maior para o menor. */
  readonly reclaim: ReadonlyArray<ReclaimItemDto>;
}
