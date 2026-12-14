import { type ContainerGroupDto, type ContainerResourceDto, type DockerResourcesDto } from '@bento/core-domain';
import { formatBytes, formatUptime } from './resourceFormat';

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

function stateText(container: ContainerResourceDto, now: number): string {
  const health = container.health ? ` · ${container.health}` : '';
  const uptime = container.state === 'running' ? ` · ${formatUptime(container.startedAt, now)}` : '';
  const restarts = container.restartCount > 0 ? ` · ${container.restartCount} reinícios` : '';
  return `${container.state}${health}${uptime}${restarts}`;
}

function ContainerRow({ container, now }: { readonly container: ContainerResourceDto; readonly now: number }) {
  const running = container.state === 'running';
  return (
    <li data-testid="resources-container" className="flex items-center gap-3 px-2.5 py-1.5">
      <span className="min-w-0 flex-1 truncate">
        <span className={`font-mono text-[10.5px] ${running ? 'text-zinc-100' : 'text-zinc-500'}`}>{container.name}</span>
        <span className="ml-2 font-mono text-[10.5px] text-zinc-500">{container.ports.join(' ')}</span>
      </span>
      <span className="w-48 shrink-0 truncate text-zinc-400">{stateText(container, now)}</span>
      <span className="w-14 shrink-0 text-right text-zinc-300">{container.cpuPercent === null ? '' : `${container.cpuPercent.toFixed(1)}%`}</span>
      <span className="w-20 shrink-0 text-right text-zinc-300">{container.memoryBytes === null ? '' : formatBytes(container.memoryBytes)}</span>
    </li>
  );
}

function Block({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <section className="rounded-md border border-white/[0.08] bg-[#1b1d23]">
      <h3 className="border-b border-white/[0.08] px-2.5 py-1.5 text-[12px] font-medium text-zinc-100">{title}</h3>
      {children}
    </section>
  );
}

function StorageBlock({ docker }: { readonly docker: DockerResourcesDto }) {
  if (docker.volumes.length === 0 && docker.images.length === 0) {
    return null;
  }
  const rows = [
    ...docker.volumes.map((volume) => ({ key: `v:${volume.name}`, kind: 'Volume', name: volume.name, size: volume.sizeBytes, note: volume.inUse ? '' : 'Órfão' })),
    ...docker.images.map((image) => ({ key: `i:${image.reference}`, kind: 'Imagem', name: image.reference, size: image.sizeBytes, note: '' }))
  ];
  return (
    <Block title="Volumes e imagens">
      <ul className="divide-y divide-white/[0.08]">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-3 px-2.5 py-1.5">
            <span className="w-14 shrink-0 text-zinc-500">{row.kind}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-300">{row.name}</span>
            <span className="w-14 shrink-0 text-zinc-400">{row.note}</span>
            <span className="w-20 shrink-0 text-right text-zinc-300">{row.size === null ? '' : formatBytes(row.size)}</span>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** Containers do projeto agrupados pelo ambiente de onde subiram, com alertas, volumes e imagens. */
export function ContainersSection({ docker, now }: { readonly docker: DockerResourcesDto; readonly now: number }) {
  if (!docker.available) {
    return <p data-testid="resources-docker-unavailable" className="px-1 text-zinc-500">Docker indisponível</p>;
  }
  return (
    <div className="space-y-3">
      {docker.alerts.length > 0 ? (
        <ul data-testid="resources-alerts" className="space-y-1 px-1">
          {docker.alerts.map((alert) => (
            <li key={alert.message} className="text-rose-300">{alert.message}</li>
          ))}
        </ul>
      ) : null}
      {docker.groups.length === 0 ? <p className="px-1 text-zinc-500">Nenhum container deste projeto</p> : null}
      {docker.groups.map((group) => (
        <Block key={`${group.kind}:${group.label ?? ''}`} title={groupTitle(group)}>
          <ul className="divide-y divide-white/[0.08]">
            {group.containers.map((container) => (
              <ContainerRow key={container.name} container={container} now={now} />
            ))}
          </ul>
        </Block>
      ))}
      <StorageBlock docker={docker} />
    </div>
  );
}
