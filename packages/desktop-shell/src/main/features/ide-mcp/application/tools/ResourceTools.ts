import { type ContainerGroupDto, type ProjectResourcesDto } from '@bento/core-domain';
import { NO_ARGS_SCHEMA, type McpTool, type ToolContext } from '../ToolTypes';
import { asJson } from './ToolHelpers';

export const REUSE_RECOMMENDATION =
  'Só informativo, não impede nada. Antes de subir containers, prefira reaproveitar os serviços que já ' +
  'estão up no projeto (mesmas portas), em vez de subir outra cópia por worktree. Se precisar de um ' +
  'container novo ou isolado, crie normalmente.';

const GROUP_NAMES: Record<ContainerGroupDto['kind'], string> = {
  environment: 'worktree',
  root: 'raiz do projeto',
  removed: 'worktree que não existe mais',
  outside: 'fora do projeto'
};

function environmentOf(group: ContainerGroupDto): string {
  return group.label && group.kind !== 'root' ? `${GROUP_NAMES[group.kind]} ${group.label}` : GROUP_NAMES[group.kind];
}

/** Resumo para a IA: o que está up (serviço, portas, ambiente de origem), o que está parado e os alertas. */
export function summarizeResources(resources: ProjectResourcesDto, workspaceDirectory: string) {
  const own = resources.worktrees.find((item) => item.directory.replace(/\/+$/, '') === workspaceDirectory.replace(/\/+$/, ''));
  const containers = resources.docker.groups.flatMap((group) =>
    group.containers.map((container) => ({ ...container, environment: environmentOf(group) }))
  );
  return {
    project: resources.projectRoot,
    yourEnvironment: own?.label ?? workspaceDirectory,
    dockerAvailable: resources.docker.available,
    running: containers
      .filter((item) => item.state === 'running')
      .map((item) => ({ service: item.service, container: item.name, environment: item.environment, owner: item.owner, ports: item.ports, health: item.health })),
    stoppedInProject: containers.filter((item) => item.state !== 'running').map((item) => item.name),
    alerts: resources.docker.alerts.map((alert) => alert.message),
    recommendation: REUSE_RECOMMENDATION
  };
}

async function listEnvironmentResources(context: ToolContext): Promise<string> {
  return asJson(summarizeResources(await context.resources.forTab(context.tabId), context.workspaceDirectory));
}

export const RESOURCE_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'list_environment_resources',
    description:
      'Informa os containers Docker que já estão rodando no projeto (serviço, portas e de qual worktree ou da raiz ' +
      'subiram), os parados e alertas (serviço duplicado entre worktrees, volume órfão). Só informativo: use antes ' +
      'de subir containers para reaproveitar o que já está up.',
    inputSchema: NO_ARGS_SCHEMA,
    run: (_args, context) => listEnvironmentResources(context)
  }
];
