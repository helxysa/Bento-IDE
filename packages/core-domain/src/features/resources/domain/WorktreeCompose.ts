/** O que o Bento precisa de um projeto do compose (lido de `docker compose config --format json`). */
export interface ComposePort {
  readonly target: number;
  readonly published: string | null;
  readonly protocol: string | null;
  readonly hostIp: string | null;
}

export interface ComposeService {
  readonly name: string;
  /** Monta com escrita uma pasta da própria worktree (`./backend:/app`): é o app, um por worktree. */
  readonly codeMount: boolean;
  readonly dependsOn: ReadonlyArray<{ readonly service: string; readonly condition: string }>;
  readonly ports: ReadonlyArray<ComposePort>;
  readonly containerName: string | null;
}

export interface ComposeProject {
  /** Nome resolvido (`name:`, `COMPOSE_PROJECT_NAME` do `.env` ou o nome da pasta). */
  readonly name: string;
  readonly services: ReadonlyArray<ComposeService>;
}

export interface WorktreeComposeInput {
  readonly worktree: ComposeProject;
  readonly original: ComposeProject;
  /** Nome que o compose daria só pela pasta da worktree: diferente do resolvido = o projeto já se nomeia. */
  readonly worktreeDefaultName: string;
  /** Arquivo do compose da worktree (caminho absoluto), de onde os apps são estendidos. */
  readonly baseFile: string;
  readonly tabIndex: number;
  readonly portOffset: number;
  /** Compose ≥ 2.24 (`!override`/`!reset`); sem isso, app por worktree não dá. */
  readonly supportsMergeTags: boolean;
}

export interface WorktreeApp {
  readonly service: string;
  readonly clone: string;
  readonly ports: ReadonlyArray<string>;
}

export type WorktreeComposePlan =
  | { readonly kind: 'skip'; readonly reason: string }
  | { readonly kind: 'share'; readonly projectName: string; readonly apps: ReadonlyArray<WorktreeApp>; readonly override: string | null };

/** Como o compose normaliza o nome da pasta: minúsculas, só `a-z0-9_-`, sem `_`/`-` no começo. */
export function normalizeComposeName(folderName: string): string {
  return folderName.toLowerCase().replace(/[^-_a-z0-9]+/g, '').replace(/^[-_]+/, '');
}

const ORIGINAL_PROFILE = 'bento-original';
const GUARD = 'bento-guard';

function cloneName(service: string, tabIndex: number): string {
  return `${service}-bento-aba${tabIndex}`;
}

function shiftedPorts(service: ComposeService, offset: number): ComposePort[] {
  return service.ports.map((port) => {
    const published = port.published && /^\d+$/.test(port.published) ? String(Number(port.published) + offset) : port.published;
    return { ...port, published };
  });
}

/**
 * Infra compartilhada e app por worktree (R69). O nome do projeto do compose fica igual ao da pasta
 * original (banco, Redis e afins são os mesmos containers, sem recriar) e cada app (quem monta o
 * código da worktree) ganha uma cópia `<app>-bento-aba<n>` na porta da aba; o app original fica num
 * perfil desligado e, se for chamado pelo nome, falha alto (`bento-guard`) em vez de pegar o código
 * desta worktree.
 */
export function planWorktreeCompose(input: WorktreeComposeInput): WorktreeComposePlan {
  const { worktree, original } = input;
  if (worktree.name !== input.worktreeDefaultName) {
    return { kind: 'skip', reason: `o compose já tem nome próprio (${worktree.name})` };
  }
  if (worktree.name === original.name) {
    return { kind: 'skip', reason: 'a pasta já tem o mesmo nome de projeto da original' };
  }
  const apps = worktree.services.filter((service) => service.codeMount);
  if (apps.length === 0) {
    return { kind: 'share', projectName: original.name, apps: [], override: null };
  }
  const appNames = new Set(apps.map((service) => service.name));
  const blocker = worktree.services.find((service) => !service.codeMount && service.dependsOn.some((dep) => appNames.has(dep.service)));
  if (blocker) {
    return { kind: 'skip', reason: `"${blocker.name}" depende do app; não dá para separar o app por worktree` };
  }
  if (!input.supportsMergeTags) {
    return { kind: 'skip', reason: 'docker compose anterior à 2.24 (sem !override)' };
  }
  if (input.portOffset <= 0) {
    return { kind: 'skip', reason: 'a aba não tem deslocamento de porta' };
  }
  const planned = apps.map((service) => ({
    service: service.name,
    clone: cloneName(service.name, input.tabIndex),
    ports: shiftedPorts(service, input.portOffset).flatMap((port) => (port.published ? [port.published] : []))
  }));
  return { kind: 'share', projectName: original.name, apps: planned, override: renderOverride(apps, appNames, input) };
}

const quote = (text: string) => JSON.stringify(text);

function portLines(service: ComposeService, offset: number): string[] {
  return shiftedPorts(service, offset).flatMap((port) => [
    `      - target: ${port.target}`,
    ...(port.published ? [`        published: ${quote(port.published)}`] : []),
    ...(port.protocol ? [`        protocol: ${quote(port.protocol)}`] : []),
    ...(port.hostIp ? [`        host_ip: ${quote(port.hostIp)}`] : [])
  ]);
}

function cloneLines(service: ComposeService, appNames: ReadonlySet<string>, input: WorktreeComposeInput): string[] {
  const deps = service.dependsOn.map((dep) => ({ ...dep, service: appNames.has(dep.service) ? cloneName(dep.service, input.tabIndex) : dep.service }));
  return [
    `  ${quote(cloneName(service.name, input.tabIndex))}:`,
    '    extends:',
    `      file: ${quote(input.baseFile)}`,
    `      service: ${quote(service.name)}`,
    '    ports: !override',
    ...(service.ports.length > 0 ? portLines(service, input.portOffset) : ['      []']),
    ...(service.containerName ? [`    container_name: ${quote(`${service.containerName}-bento-aba${input.tabIndex}`)}`] : []),
    ...(deps.length > 0 ? ['    depends_on: !override', ...deps.flatMap((dep) => [`      ${quote(dep.service)}:`, `        condition: ${quote(dep.condition)}`])] : [])
  ];
}

function renderOverride(apps: ReadonlyArray<ComposeService>, appNames: ReadonlySet<string>, input: WorktreeComposeInput): string {
  const originals = apps.flatMap((service) => [
    `  ${quote(service.name)}:`,
    `    profiles: [${quote(ORIGINAL_PROFILE)}]`,
    '    depends_on:',
    `      ${quote(GUARD)}:`,
    '        condition: service_started'
  ]);
  const guard = [
    `  ${quote(GUARD)}:`,
    `    profiles: [${quote(ORIGINAL_PROFILE)}]`,
    `    image: ${quote(`bento-worktree-guard/use-the-bento-aba${input.tabIndex}-services:none`)}`,
    '    pull_policy: never'
  ];
  return [
    '# Gerado pelo Bento para esta aba (R69): o app desta worktree roda como <app>-bento-aba<n>, na porta da aba.',
    'services:',
    ...originals,
    ...apps.flatMap((service) => cloneLines(service, appNames, input)),
    ...guard,
    ''
  ].join('\n');
}
