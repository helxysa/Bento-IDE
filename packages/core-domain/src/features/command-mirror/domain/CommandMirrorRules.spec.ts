import { describe, expect, it } from 'vitest';
import { commandTitle, isReadOnlyCommand } from './CommandMirrorRules';

describe('isReadOnlyCommand', () => {
  it.each([
    'ls -la',
    'cat package.json | head -20',
    'git status',
    'git diff --stat && git log --oneline -5',
    'cd packages/core && grep -rn foo src 2>/dev/null',
    'git branch -a',
    'git worktree list',
    'find . -name "*.ts" | wc -l',
    'sed -n 1,20p arquivo.ts'
  ])('só leitura: %s', (command) => {
    expect(isReadOnlyCommand(command)).toBe(true);
  });

  it.each([
    'npm install',
    'yarn add zod',
    'python manage.py makemigrations',
    'uv pip install -r requirements.txt',
    'echo oi > arquivo.txt',
    'cat <<EOF > a.txt\noi\nEOF',
    'ls $(rm -rf x)',
    'ls `touch x`',
    'git commit -m "x"',
    'git branch -D velha',
    'git stash',
    'find . -name "*.tmp" -delete',
    'sed -i s/a/b/ arquivo',
    'sudo ls',
    'ls && npm test',
    'FOO=1 node script.js'
  ])('muda algo ou roda código: %s', (command) => {
    expect(isReadOnlyCommand(command)).toBe(false);
  });
});

describe('commandTitle', () => {
  it.each([
    ['npm install', 'npm install'],
    ['cd packages/app && yarn build', 'yarn build'],
    ['NODE_ENV=test /usr/bin/node script.js', 'node'],
    ['python manage.py migrate', 'python'],
    ['alembic upgrade head', 'alembic upgrade'],
    ['curl -H "Authorization: Bearer abc" https://x', 'curl'],
    ['export TOKEN=segredo', 'export'],
    ['', 'comando']
  ])('%s → %s', (command, title) => {
    expect(commandTitle(command)).toBe(title);
  });
});
