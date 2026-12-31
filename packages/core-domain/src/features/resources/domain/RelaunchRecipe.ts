/** O que se leu do processo para poder subir outro igual. */
export interface LaunchInfo {
  readonly argv: ReadonlyArray<string>;
  /** Caminho real do executável (`/proc/<pid>/exe`). */
  readonly executable: string;
  readonly folder: string;
  /** `PORT` do ambiente dele, a única outra variável guardada. */
  readonly port: number | null;
}

export interface RelaunchRecipe {
  /** Estável entre `pid`s: mesma pasta e portas, mesmo servidor. */
  readonly id: string;
  /** Aba dona: o servidor religado continua sendo dela. */
  readonly tabSession: string;
  readonly name: string;
  readonly folder: string;
  readonly argv: ReadonlyArray<string>;
  /** Pasta do `node` que o rodava (nvm, fnm): entra no PATH ao religar. */
  readonly nodeDir: string | null;
  readonly port: number | null;
  readonly ports: ReadonlyArray<number>;
}

export type RecipeResult = { readonly recipe: RelaunchRecipe } | { readonly reason: string };

export interface RecipeOwner {
  readonly tabSession: string;
  readonly name: string;
  readonly ports: ReadonlyArray<number>;
  /** Valores de `.bento/segredos.env`: comando que os contém não é gravado. */
  readonly secrets: ReadonlyArray<string>;
}

const PACKAGE_MANAGER_TITLE = /^(npm|pnpm|yarn)( [\w:.=/@-]+)+$/;
const SECRET_PATTERNS = [
  // `x=valor`, `--x valor` e `x: valor` com nome de segredo, também dentro de `sh -c`.
  /(token|secret|pass|pwd|credential|auth|key)[\w-]*(["']?\s*[=:]\s*|\s+)[^\s-]/i,
  // Qualquer usuário na URL: o token pode ser o próprio usuário.
  /:\/\/[^/\s]*@/,
  /bearer\s+\S+/i,
  /eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/
];

/** Início da faixa de portas que o Linux dá a quem não pede porta (`ip_local_port_range`). */
const FIRST_TEMPORARY_PORT = 32768;

/**
 * Só portas sorteadas pelo sistema (teste, build): não é servidor para ligar de novo. Porta alta
 * pedida no `PORT` ou no comando é de propósito e continua valendo.
 */
export function isTemporaryServer(ports: ReadonlyArray<number>, port: number | null, argv: ReadonlyArray<string>): boolean {
  const asked = (value: number) => value === port || argv.some((word) => new RegExp(`(^|\\D)${value}(\\D|$)`).test(word));
  return ports.length > 0 && ports.every((value) => value >= FIRST_TEMPORARY_PORT && !asked(value));
}

export function recipeOf(launch: LaunchInfo, owner: RecipeOwner): RecipeResult {
  const argv = wordsOf(launch.argv);
  if (typeof argv === 'string') {
    return { reason: argv };
  }
  if (hasSecret(argv, owner.secrets)) {
    return { reason: 'o comando tem senha ou token' };
  }
  if (isTemporaryServer(owner.ports, launch.port, argv)) {
    return { reason: 'porta temporária (teste ou build)' };
  }
  const slash = launch.executable.lastIndexOf('/');
  return {
    recipe: {
      id: recipeId(launch.folder, owner.ports),
      tabSession: owner.tabSession,
      name: owner.name,
      folder: launch.folder,
      argv,
      nodeDir: launch.executable.slice(slash + 1) === 'node' ? launch.executable.slice(0, slash) : null,
      port: launch.port,
      ports: owner.ports
    }
  };
}

/** Na dúvida, é segredo: o comando não é guardado (R92). */
export function hasSecret(argv: ReadonlyArray<string>, secrets: ReadonlyArray<string>): boolean {
  const line = argv.join(' ');
  return SECRET_PATTERNS.some((pattern) => pattern.test(line)) || secrets.some((secret) => secret && line.includes(secret));
}

/** Os argumentos de verdade, ou o motivo de não dar para repeti-los. */
function wordsOf(raw: ReadonlyArray<string>): string[] | string {
  // Quem troca o título do processo deixa o resto do espaço em branco.
  const argv = [...raw];
  while (argv.length > 0 && argv.at(-1) === '') {
    argv.pop();
  }
  const [first, ...rest] = argv;
  if (first === undefined) {
    return 'não deu para ler o comando';
  }
  if (rest.length > 0 || !first.includes(' ')) {
    return argv;
  }
  return PACKAGE_MANAGER_TITLE.test(first) ? first.split(' ') : 'o programa reescreve a própria linha de comando';
}

/** FNV-1a: só para dar um nome curto e válido de sessão do tmux. */
export function recipeId(folder: string, ports: ReadonlyArray<number>): string {
  let hash = 0x811c9dc5;
  for (const char of `${folder}|${ports.join(',')}`) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
