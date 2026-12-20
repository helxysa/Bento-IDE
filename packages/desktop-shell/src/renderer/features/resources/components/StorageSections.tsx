import { type DockerResourcesDto, type ProjectVolumeDto } from '@bento/core-domain';
import { Trash2 } from 'lucide-react';
import { formatBytes } from './resourceFormat';
import { ResourceIconButton } from './ResourceIconButton';
import { SectionTitle } from './SectionTitle';

const LIST = 'divide-y divide-white/[0.08] rounded-md border border-white/[0.08] bg-[#1b1d23]';

function volumeNote(volume: ProjectVolumeDto): string {
  if (volume.inUseByRunning) {
    return 'Em uso por container ligado';
  }
  return volume.inUse ? 'Preso a container desligado' : 'Órfão (nenhum container usa)';
}

function VolumeRow(props: { readonly volume: ProjectVolumeDto; readonly busy: boolean; readonly onRemove: (volume: ProjectVolumeDto) => void }) {
  const { volume, busy, onRemove } = props;
  const label = volume.inUseByRunning ? `Desligue o container para apagar ${volume.name}` : `Apagar volume ${volume.name}`;
  return (
    <li data-testid="resources-volume" className="flex items-center gap-3 px-2.5 py-1.5">
      <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-300">{volume.name}</span>
      <span className="w-44 shrink-0 text-zinc-400">{volumeNote(volume)}</span>
      <span className="w-20 shrink-0 text-right text-zinc-300">{volume.sizeBytes === null ? '' : formatBytes(volume.sizeBytes)}</span>
      <ResourceIconButton icon={Trash2} label={label} disabled={busy || volume.inUseByRunning} onClick={() => onRemove(volume)} />
    </li>
  );
}

export interface VolumesPartProps {
  readonly docker: DockerResourcesDto;
  readonly pending: ReadonlySet<string>;
  readonly onRemove: (volume: ProjectVolumeDto) => void;
}

export function VolumesPart({ docker, pending, onRemove }: VolumesPartProps) {
  return (
    <>
      <SectionTitle
        title="Volumes"
        description="Dados que o Docker guarda fora do container (banco, arquivos enviados, node_modules); continuam no disco mesmo depois que o container sai."
      />
      {docker.volumes.length > 0 ? (
        <ul className={LIST}>
          {docker.volumes.map((volume) => (
            <VolumeRow key={volume.name} volume={volume} busy={pending.has(volume.name)} onRemove={onRemove} />
          ))}
        </ul>
      ) : (
        <p className="px-1 text-zinc-500">Nenhum volume deste projeto</p>
      )}
    </>
  );
}

export function ImagesPart({ docker }: { readonly docker: DockerResourcesDto }) {
  return (
    <>
      <SectionTitle title="Imagens" description="Modelos de onde os containers são criados; ocupam disco, não RAM." />
      {docker.images.length > 0 ? (
        <ul className={LIST}>
          {docker.images.map((image) => (
            <li key={image.reference} className="flex items-center gap-3 px-2.5 py-1.5">
              <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-300">{image.reference}</span>
              <span className="w-20 shrink-0 text-right text-zinc-300">{image.sizeBytes === null ? '' : formatBytes(image.sizeBytes)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-1 text-zinc-500">Nenhuma imagem deste projeto</p>
      )}
    </>
  );
}
