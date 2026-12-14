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
      <h4 className="border-b border-white/[0.08] px-2.5 py-1.5 font-medium text-zinc-300">{title}</h4>
      {children}
    </section>
  );
}

/** Título de cada parte da tela, com uma linha dizendo o que é aquilo. */
export function SectionTitle({ title, description }: { readonly title: string; readonly description: string }) {
  return (
    <div className="px-1 pt-2">
      <h3 className="text-[12px] font-medium text-zinc-100">{title}</h3>
      <p className="text-zinc-500">{description}</p>
    </div>
  );
}

interface StorageRow {
  readonly key: string;
  readonly name: string;
  readonly size: number | null;
  readonly note: string;
}

function StorageList({ rows }: { readonly rows: ReadonlyArray<StorageRow> }) {
  return (
    <ul className="divide-y divide-white/[0.08] rounded-md border border-white/[0.08] bg-[#1b1d23]">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-3 px-2.5 py-1.5">
          <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-300">{row.name}</span>
          <span className="w-40 shrink-0 text-zinc-400">{row.note}</span>
          <span className="w-20 shrink-0 text-right text-zinc-300">{row.size === null ? '' : formatBytes(row.size)}</span>
        </li>
      ))}
    </ul>
  );
}

function VolumesPart({ docker }: { readonly docker: DockerResourcesDto }) {
  const rows = docker.volumes.map((volume) => ({
    key: volume.name,
    name: volume.name,
    size: volume.sizeBytes,
    note: volume.inUse ? 'Em uso' : 'Órfão (nenhum container usa)'
  }));
  return (
    <>
      <SectionTitle
        title="Volumes"
        description="Dados que o Docker guarda fora do container (banco, arquivos enviados, node_modules); continuam no disco mesmo depois que o container sai."
      />
      {rows.length > 0 ? <StorageList rows={rows} /> : <p className="px-1 text-zinc-500">Nenhum volume deste projeto</p>}
    </>
  );
}

function ImagesPart({ docker }: { readonly docker: DockerResourcesDto }) {
  const rows = docker.images.map((image) => ({ key: image.reference, name: image.reference, size: image.sizeBytes, note: '' }));
  return (
    <>
      <SectionTitle title="Imagens" description="Modelos de onde os containers são criados; ocupam disco, não RAM." />
      {rows.length > 0 ? <StorageList rows={rows} /> : <p className="px-1 text-zinc-500">Nenhuma imagem deste projeto</p>}
    </>
  );
}

function ContainersPart({ docker, now }: { readonly docker: DockerResourcesDto; readonly now: number }) {
  return (
    <>
      <SectionTitle
        title="Containers"
        description="Serviços rodando no Docker (API, banco, fila…), agrupados pela pasta de onde o compose subiu. Gastam CPU e RAM."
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
        <Block key={`${group.kind}:${group.label ?? ''}`} title={groupTitle(group)}>
          <ul className="divide-y divide-white/[0.08]">
            {group.containers.map((container) => (
              <ContainerRow key={container.name} container={container} now={now} />
            ))}
          </ul>
        </Block>
      ))}
    </>
  );
}

/** Containers (agrupados pelo ambiente de onde subiram), volumes e imagens do projeto, cada um com o que é. */
export function ContainersSection({ docker, now }: { readonly docker: DockerResourcesDto; readonly now: number }) {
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
      <ContainersPart docker={docker} now={now} />
      <VolumesPart docker={docker} />
      <ImagesPart docker={docker} />
    </div>
  );
}
