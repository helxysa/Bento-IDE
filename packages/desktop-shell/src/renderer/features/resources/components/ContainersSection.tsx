import { type ContainerGroupDto, type ContainerResourceDto, type DockerResourcesDto, type ProjectVolumeDto } from '@bento/core-domain';
import { SwitchToggle } from '../../../shared/ui';
import { formatBytes, formatUptime } from './resourceFormat';
import { SectionTitle } from './SectionTitle';
import { ImagesPart, VolumesPart } from './StorageSections';

function groupTitle(group: ContainerGroupDto): string {
  switch (group.kind) {
    case 'environment':
      return `Worktree ${group.label ?? ''}`;
    case 'root':
      return 'Raiz do projeto';
    case 'removed':
      return `Worktree que não existe mais · ${group.label ?? ''}`;
    default:
      return 'Fora de ambiente';
  }
}

/** Ligado ou desligado já aparece na chave; aqui só o que muda a decisão (saúde, tempo no ar, reinícios). */
function stateText(container: ContainerResourceDto, now: number): string {
  if (container.state !== 'running') {
    return '';
  }
  const parts = [container.health, formatUptime(container.startedAt, now), container.restartCount > 0 ? `${container.restartCount} reinícios` : null];
  return parts.filter(Boolean).join(' · ');
}

export interface ContainerActionsProps {
  readonly pending: ReadonlySet<string>;
  readonly onToggle: (name: string, running: boolean) => void;
}

interface ContainerRowProps extends ContainerActionsProps {
  readonly container: ContainerResourceDto;
  readonly now: number;
  /** Fora do projeto: só mostra, sem chave. */
  readonly ownedByProject: boolean;
}

function ContainerRow({ container, now, ownedByProject, pending, onToggle }: ContainerRowProps) {
  const running = container.state === 'running';
  return (
    <li data-testid="resources-container" className="flex items-center gap-3 px-2.5 py-1.5">
      <span className="flex w-7 shrink-0 justify-center">
        {ownedByProject ? (
          <SwitchToggle
            label={`${running ? 'Desligar' : 'Ligar'} ${container.name}`}
            checked={running}
            disabled={pending.has(container.name)}
            onChange={(next) => onToggle(container.name, next)}
          />
        ) : null}
      </span>
      <span className="min-w-0 flex-1 truncate">
        <span className={`font-mono text-[10.5px] ${running ? 'text-zinc-100' : 'text-zinc-500'}`}>{container.name}</span>
        <span className="ml-2 font-mono text-[10.5px] text-zinc-500">{container.ports.join(' ')}</span>
        {container.owner ? <span className="ml-2 text-zinc-500">{container.owner}</span> : null}
      </span>
      <span className="w-40 shrink-0 truncate text-zinc-400">{stateText(container, now)}</span>
      <span className="w-14 shrink-0 text-right text-zinc-300">{container.cpuPercent === null ? '' : `${container.cpuPercent.toFixed(1)}%`}</span>
      <span className="w-20 shrink-0 text-right text-zinc-300">{container.memoryBytes === null ? '' : formatBytes(container.memoryBytes)}</span>
    </li>
  );
}

function ContainersPart({ docker, now, ...actions }: { readonly docker: DockerResourcesDto; readonly now: number } & ContainerActionsProps) {
  return (
    <>
      <SectionTitle
        title="Containers"
        description="Serviços rodando no Docker (API, banco, fila…), agrupados pela pasta de onde o compose subiu. Desligar não apaga o container nem os volumes."
      />
      {docker.alerts.length > 0 ? (
        <ul data-testid="resources-alerts" className="space-y-1 px-1">
          {docker.alerts.map((alert) => (
            <li key={alert.message} className="text-rose-300">{alert.message}</li>
          ))}
        </ul>
      ) : null}
      {docker.groups.length === 0 ? <p className="px-1 text-zinc-500">Nenhum container deste projeto</p> : null}
      {docker.groups.map((group) => (
        <section key={`${group.kind}:${group.label ?? ''}`} className="rounded-md border border-white/[0.08] bg-[#1b1d23]">
          <h4 className="border-b border-white/[0.08] px-2.5 py-1.5 font-medium text-zinc-300">{groupTitle(group)}</h4>
          <ul className="divide-y divide-white/[0.08]">
            {group.containers.map((container) => (
              <ContainerRow key={container.name} container={container} now={now} ownedByProject={group.kind !== 'outside'} {...actions} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export interface ContainersSectionProps extends ContainerActionsProps {
  readonly docker: DockerResourcesDto;
  readonly now: number;
  readonly onRemoveVolume: (volume: ProjectVolumeDto) => void;
}

/** Containers (agrupados pelo ambiente de onde subiram), volumes e imagens do projeto, cada um com o que é. */
export function ContainersSection({ docker, now, pending, onToggle, onRemoveVolume }: ContainersSectionProps) {
  if (!docker.available) {
    return (
      <>
        <SectionTitle title="Containers" description="Serviços rodando no Docker." />
        <p data-testid="resources-docker-unavailable" className="px-1 text-zinc-500">Docker indisponível</p>
      </>
    );
  }
  return (
    <div className="space-y-2">
      <ContainersPart docker={docker} now={now} pending={pending} onToggle={onToggle} />
      <VolumesPart docker={docker} pending={pending} onRemove={onRemoveVolume} />
      <ImagesPart docker={docker} />
    </div>
  );
}
