import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';
import { productionSources } from './fitness-sources';
import { expectWithinBaseline } from './ratchet';

/** Onde se escolhe o adaptador do sistema; o resto do código recebe o que precisa pronto. */
const PLATFORM_HOMES = /^packages\/desktop-shell\/src\/main\/(bootstrap|platform)\//;
const PLATFORM_CHECK = /process\.platform|os\.platform\(\)|os\.type\(\)/;

describe('FF-101: o sistema só é consultado em um lugar', () => {
  it('process.platform só em main/bootstrap e main/platform', () => {
    const violations = productionSources()
      .filter((file) => !PLATFORM_HOMES.test(file.rel) && PLATFORM_CHECK.test(file.content))
      .map((file) => file.rel);
    expect(violations).toEqual([]);
  });
});

describe('FF-104: worktree só é apagada por quem cuida dos links dentro dela', () => {
  it('`git worktree remove` só em main/platform/worktreeRemover.ts', () => {
    const callers = productionSources()
      .filter((file) => /['"`]worktree['"`],\s*['"`]remove['"`]/.test(file.content))
      .map((file) => file.rel);
    expect(callers).toEqual(['packages/desktop-shell/src/main/platform/worktreeRemover.ts']);
  });
});

describe('FF-105: programa com filhos só é encerrado por quem conhece o sistema', () => {
  it('sinal para o grupo de processos e `taskkill` só em main/platform/processTrees.ts', () => {
    // O core não abre programa (FF-01); lá o nome é só um comando que não religa sozinho.
    const callers = productionSources()
      .filter((file) => !file.rel.startsWith('packages/core-domain/'))
      .filter((file) => /\bkill\(\s*-|taskkill/.test(file.content))
      .map((file) => file.rel);
    expect(callers).toContain('packages/desktop-shell/src/main/platform/processTrees.ts');
    expectWithinBaseline(
      'process-group-kill',
      callers.filter((file) => !PLATFORM_HOMES.test(file))
    );
  });
});

describe('FF-106: programa de fundo abre direto, sem shell e sem janela piscando', () => {
  const opensProgram = /\b(?:spawn|spawnSync|execFile|execFileSync|execFileAsync)\(/;
  const sources = productionSources().filter((file) => file.rel.startsWith('packages/'));

  it('nunca `shell: true` (quem passa pelo cmd.exe reinterpreta aspas, % e &) nem `wmic`, que o Windows 11 já não traz', () => {
    expect(sources.filter((file) => /\bshell: true\b|\bwmic\b|\bexecSync\(/i.test(file.content)).map((file) => file.rel)).toEqual([]);
  });

  it('quem abre programa pede `windowsHide`; os que só rodam no Linux estão na lista, que só diminui', () => {
    const visible = sources.filter((file) => opensProgram.test(file.content) && !/windowsHide|\.spawnOptions\b/.test(file.content));
    expectWithinBaseline(
      'visible-programs',
      visible.map((file) => file.rel)
    );
  });
});

describe('FF-114: programa abre pelo caminho completo, nunca por um nome que o repositório possa ocupar', () => {
  const MAIN = 'packages/desktop-shell/src/main';
  const sources = productionSources().filter((file) => file.rel.startsWith('packages/'));
  const matching = (...patterns: RegExp[]): string[] => sources.filter((file) => patterns.every((pattern) => pattern.test(file.content))).map((file) => file.rel);

  it('nome fixo só no que roda no Linux: no Windows, ele abre primeiro o `.exe` da pasta de trabalho', () => {
    const fixedName = /\b(?:spawn|spawnSync|execFile|execFileSync|execFileAsync)\(\s*['"`][\w.-]+['"`]/;
    expect(matching(fixedName).sort()).toEqual([`${MAIN}/features/task-tabs/infrastructure/orphanTheiaBackends.ts`, `${MAIN}/platform/programLookup.ts`]);
  });

  it('script do npm abre pelo `locatedCall`; só o login usa o nome do Node, e o PowerShell não procura na pasta atual', () => {
    const opensProgram = /\b(?:spawn|spawnSync|execFile|execFileSync|execFileAsync)\(/;
    expect(matching(opensProgram, /\bprogramCall\(/)).toEqual([`${MAIN}/platform/loginTerminal.ts`]);
  });
});

describe('FF-110: roteiro de PowerShell do Bento só enxerga os módulos do Windows', () => {
  it('quem abre o PowerShell em segundo plano começa por WINDOWS_MODULES_ONLY: módulos da máquina já o fizeram passar de 20 s', () => {
    const scripts = productionSources().filter((file) => /'-NonInteractive'/.test(file.content));
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((file) => !/\$\{WINDOWS_MODULES_ONLY\}/.test(file.content)).map((file) => file.rel)).toEqual([]);
  });
});

describe('FF-108: apagar síncrono funciona em pasta com acento', () => {
  it('nunca `rmSync`: no Windows ele não apaga nem avisa; arquivo sai com `unlinkSync`, pasta com `removeFolderNow`', () => {
    expect(
      productionSources()
        .filter((file) => /\brmSync\(/.test(file.content))
        .map((file) => file.rel)
    ).toEqual([]);
  });
});

describe('FF-112: esperar quem segura um arquivo é trabalho de um lugar só', () => {
  it('nunca `maxRetries`: o Node repete em cada nível da pasta, e uma árvore funda presa leva minutos; use `removeTree`', () => {
    expect(
      productionSources()
        .filter((file) => /\bmaxRetries:/.test(file.content))
        .map((file) => file.rel)
    ).toEqual([]);
  });
});

describe('FF-107: sessão de terminal é descrita por programa e argumentos', () => {
  it('roteiro de `sh` (`kind: posix`) só em quem ainda não tem o equivalente do Windows, e a lista só diminui', () => {
    const creators = productionSources().filter((file) => /kind: 'posix',/.test(file.content));
    expectWithinBaseline(
      'posix-sessions',
      creators.map((file) => file.rel)
    );
  });
});

describe('FF-102: o repositório abre e roda no Windows e no Linux', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO_ROOT, encoding: 'utf-8' }).split('\0').filter(Boolean);

  it('nenhum par de arquivos que só difere em maiúscula, com ou sem extensão de código', () => {
    const byKey = new Map<string, string[]>();
    for (const file of tracked.filter((name) => !name.endsWith('.spec.ts') && !name.endsWith('.spec.tsx'))) {
      const key = file.replace(/\.(ts|tsx|js|mjs)$/, '').toLowerCase();
      byKey.set(key, [...(byKey.get(key) ?? []), file]);
    }
    const collisions = [...byKey.values()].filter((files) => new Set(files.map((file) => file.replace(/\.(ts|tsx|js|mjs)$/, ''))).size > 1);
    expect(collisions).toEqual([]);
  });

  it('scripts do package.json sem sintaxe que só existe no sh', () => {
    const violations = tracked
      .filter((file) => /(^|\/)package\.json$/.test(file) && !file.includes('/fixtures/'))
      .flatMap((file) => {
        const { scripts = {} } = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, file), 'utf-8')) as { scripts?: Record<string, string> };
        return Object.entries(scripts)
          .filter(([, command]) => /\$[A-Z{(]|'|\b(rm|cp|mv|mkdir|export) |^[A-Z_]+=/.test(command))
          .map(([name, command]) => `${file} ${name}: ${command}`);
      });
    expect(violations).toEqual([]);
  });

  it('pasta é ligada por `junction`: o link `dir` exige administrador ou modo de desenvolvedor, e o CI, que tem permissão, não acusa', () => {
    const violations = tracked
      .filter((file) => /\.(ts|mjs|js)$/.test(file))
      .filter((file) => /\bsymlink(?:Sync)?\([^;]*,\s*['"]dir['"]/.test(fs.readFileSync(path.join(REPO_ROOT, file), 'utf-8')));
    expect(violations).toEqual([]);
  });

  it('texto em LF em qualquer máquina (.gitattributes)', () => {
    expect(fs.readFileSync(path.join(REPO_ROOT, '.gitattributes'), 'utf-8')).toMatch(/^\* text=auto eol=lf$/m);
  });
});

describe('FF-103: teste que não roda no Windows diz o porquê', () => {
  const specs = collectFiles(path.join(REPO_ROOT, 'packages'), ['.spec.ts', '.spec.tsx'], false).map((abs) => ({
    rel: toRelativeRepoPath(abs),
    content: fs.readFileSync(abs, 'utf-8')
  }));

  it('spec não pergunta o sistema: usa linuxOnly, windowsOnly ou windowsPending, com motivo escrito', () => {
    const raw = specs.filter((file) => PLATFORM_CHECK.test(file.content)).map((file) => file.rel);
    const withoutReason = specs.flatMap((file) =>
      [...file.content.matchAll(/^\s*(linuxOnly|windowsOnly|windowsPending)\((.*)$/gm)]
        .filter(([, helper, rest = '']) => !(helper === 'windowsPending' ? /^'M[2-5]', '[^']{8,}'\)/ : /^'[^']{4,}'\)/).test(rest))
        .map(([line]) => `${file.rel} ${line.trim()}`)
    );
    expect({ raw, withoutReason }).toEqual({ raw: [], withoutReason: [] });
  });

  it('teste de tela roda nos dois sistemas: a diferença entre eles fica em tests/e2e/bento.ts', () => {
    const tied = collectFiles(path.join(REPO_ROOT, 'tests/e2e'), ['.ts'], false)
      .filter((file) => /process\.platform|os\.platform\(\)|\/usr\/bin\//.test(fs.readFileSync(file, 'utf-8')))
      .map(toRelativeRepoPath);
    expect(tied).toEqual(['tests/e2e/bento.ts']);
  });

  it('o que falta no Windows só diminui, marco a marco (docs/planos/PLANO-port-windows.md)', () => {
    const pending = specs.flatMap((file) =>
      [...file.content.matchAll(/windowsPending\('(M\d)', '([^']+)'\)\.(?:it|describe)\(\s*['"`](.+?)['"`],/g)].map(
        ([, milestone, what, title]) => `${milestone} ${what}: ${file.rel.split('/').pop()} › ${title}`
      )
    );
    expect(pending).toHaveLength(specs.reduce((total, file) => total + (file.content.match(/windowsPending\('/g) ?? []).length, 0));
    expectWithinBaseline('windows-pending', pending);
  });
});
