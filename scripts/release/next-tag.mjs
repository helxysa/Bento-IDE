// Release automática: a próxima versão quando a main avança. Escreve `tag=vX.Y.Z` (patch a mais que a
// maior tag) ou `tag=` se o commit já tem versão. Uso: node scripts/release/next-tag.mjs (fetch-depth 0)
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const VERSION = /^v(\d+)\.(\d+)\.(\d+)$/;

export function nextTag(tags, tagsOnHead) {
  if (tagsOnHead.some((tag) => VERSION.test(tag))) return '';
  const last = tags
    .map((tag) => VERSION.exec(tag)?.slice(1).map(Number))
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    .at(-1);
  if (!last) throw new Error('nenhuma tag vX.Y.Z no histórico: crie a primeira à mão');
  return `v${last[0]}.${last[1]}.${last[2] + 1}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf-8' }).split('\n').filter(Boolean);
  console.log(`tag=${nextTag(git('tag', '--list', 'v*'), git('tag', '--points-at', 'HEAD'))}`);
}
