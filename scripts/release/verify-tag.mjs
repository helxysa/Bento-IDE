// Confere a tag antes de qualquer build da Release: formato vX.Y.Z, maior que todas as anteriores (o
// updater ignora versão igual ou menor) e commit já na main (fluxo fast-forward). Uso:
//   node scripts/release/verify-tag.mjs v0.1.37    (precisa do histórico e das tags: fetch-depth 0)
import { execFileSync } from 'node:child_process';

const tag = process.argv[2] ?? '';
const git = (...args) => execFileSync('git', args, { encoding: 'utf-8' }).trim();
const parse = (name) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(name)?.slice(1).map(Number) ?? null;
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const failures = [];

const version = parse(tag);
if (!version) {
  failures.push(`tag "${tag}" fora do formato vX.Y.Z`);
} else {
  const previous = git('tag', '--list', 'v*')
    .split('\n')
    .filter((name) => name && name !== tag)
    .map(parse)
    .filter(Boolean)
    .sort(compare)
    .at(-1);
  if (previous && compare(version, previous) <= 0) {
    failures.push(`${tag} não é maior que v${previous.join('.')}: o app instalado não atualizaria`);
  }
  try {
    git('merge-base', '--is-ancestor', `${tag}^{commit}`, 'origin/main');
  } catch {
    failures.push(`o commit de ${tag} não está na main: suba a branch e avance a main (fast-forward) antes da tag`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FALHA ${failure}`);
  process.exit(1);
}
console.log(`ok    ${tag}: formato, maior que a anterior e já na main`);
