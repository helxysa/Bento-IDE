// Confere a geometria dos cartões no Theia de verdade, em Chromium sem janela (R23).
// Uso: `yarn build:ide && node scripts/check-cards.mjs [--baseline] [--shots <pasta>]`.
// `--baseline` só mede e imprime; sem ele, qualquer regra de geometria quebrada encerra com erro.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

if (process.platform === 'win32') {
  // O CLI da conferência é uma sessão do tmux; a etapa 4 do CI roda no Linux e barra a versão dos dois sistemas.
  console.log('Geometria dos cartões: só no Linux.');
  process.exit(0);
}

const ROOT = path.resolve(import.meta.dirname, '..');
const APP = path.join(ROOT, 'packages/ide-workbench/app-browser');
const BASELINE = process.argv.includes('--baseline');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
/** Janela 1440 com a lateral aberta; janela 920 com as duas encolhidas. */
const WIDE = 1216;
const NARROW = 892;
const HEIGHT = 828;
const GAP = 8;
/** O painel do CLI tem 280 no mínimo, contando a barra de ícones vazia de 48 (como antes dos cartões). */
const MIN_CLI_PX = 232;

const failures = [];
/** No GitHub o motivo vira anotação da execução: o log inteiro só abre com login. */
const annotate = (text) => process.env.GITHUB_ACTIONS && console.log(`::error title=Geometria dos cartões::${String(text).replaceAll('\n', '%0A')}`);
process.on('uncaughtException', (error) => {
  annotate(error.stack ?? error);
  console.error(error);
  process.exit(1);
});
const check = (ok, message) => {
  if (!ok) {
    failures.push(message);
  }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

if (!fs.existsSync(path.join(APP, 'lib/backend/main.js'))) {
  throw new Error('IDE não construída: rode `yarn build:ide` antes.');
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-cards-'));
const workspace = path.join(home, 'ws');
fs.mkdirSync(workspace);
fs.writeFileSync(path.join(workspace, 'exemplo.ts'), 'export const soma = (a: number, b: number) => a + b;\n');
const socketPath = path.join(home, 'tmux.sock');
execFileSync('tmux', ['-S', socketPath, 'new-session', '-d', '-s', 'cli', 'sh']);

const port = await freePort();
const backend = spawn(process.execPath, [path.join(APP, 'lib/backend/main.js'), '--hostname=127.0.0.1', `--port=${port}`, `--plugins=local-dir:${path.join(APP, 'plugins')}`], {
  detached: true,
  stdio: 'ignore',
  env: { ...process.env, HOME: home, THEIA_CONFIG_DIR: path.join(home, 'theia') }
});
const browser = await chromium.launch();

async function open(width) {
  const page = await browser.newPage({ viewport: { width, height: HEIGHT } });
  await page.addInitScript(() => {
    window.__ready = {};
    window.__reported = [];
    window.bentoClaudePanel = {
      reportReady: (stage) => (window.__ready[stage] = performance.now()),
      reportWidth: (px) => window.__reported.push(px),
      reportState: () => {}
    };
  });
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(`http://127.0.0.1:${port}/#${workspace}`);
      break;
    } catch (error) {
      if (attempt > 60) {
        throw error;
      }
      await sleep(500);
    }
  }
  await page.waitForFunction(() => window.__ready.ide, null, { timeout: 60_000 });
  await page.evaluate(() => {
    const container = window.theia.container;
    const keys = [...container._bindingDictionary._map.keys()];
    window.__commands = container.get(keys.find((key) => String(key) === 'Symbol(CommandService)'));
    window.__shell = container.get(keys.find((key) => typeof key === 'function' && key.prototype?.collapsePanel && key.prototype?.addWidget));
  });
  // O "pronto" sai antes de o explorador existir, e abrir a lateral vazia não faz nada.
  await page.waitForFunction(() => window.__shell.getWidgets('left').some((widget) => widget.id === 'explorer-view-container'), null, { timeout: 30_000 });
  return page;
}

const run = (page, command) => page.evaluate((id) => window.__commands.executeCommand(id).then(() => null, (error) => String(error)), command);
const settle = () => sleep(900);

async function showCli(page, visible = true) {
  await page.evaluate(
    (detail) => window.dispatchEvent(new CustomEvent('bento:claude-terminal', { detail })),
    { visible, widthPx: await page.evaluate(() => window.__reported.at(-1) ?? null), launch: { socketPath, sessionName: 'cli', workingDirectory: workspace } }
  );
  if (visible) {
    await page.waitForFunction(() => window.__ready.cli, null, { timeout: 30_000 });
  }
  await settle();
}

/** Pelo explorador: com o foco no terminal do CLI, o atalho de abrir arquivo iria para ele. */
async function openFile(page) {
  await page.evaluate(async () => {
    await window.__shell.expandPanel('left');
    await window.__shell.revealWidget('explorer-view-container');
  });
  await settle();
  if (SHOTS) {
    await page.screenshot({ path: path.join(SHOTS, 'antes-de-abrir.png') });
  }
  await page.locator('#theia-left-content-panel').getByText('exemplo.ts').first().dblclick();
  await settle();
}

/** Retângulo visível de cada área (o que a pessoa vê, não o tamanho que o Theia guarda). */
const measure = (page) =>
  page.evaluate(() => {
    const inner = '> .lm-BoxPanel-child:not(.theia-app-sidebar-container)';
    const selectors = {
      left: `#theia-left-content-panel ${inner}`,
      main: '#theia-main-content-panel',
      bottom: '#theia-bottom-content-panel',
      right: `#theia-right-content-panel ${inner}`,
      cli: '#theia-right-content-panel .xterm-screen'
    };
    return Object.fromEntries(
      Object.entries(selectors).map(([name, selector]) => {
        const node = document.querySelector(selector);
        const box = node?.getBoundingClientRect();
        return [name, node && node.offsetParent !== null && box.width > 1 && box.height > 1 ? { x: box.x, y: box.y, w: box.width, h: box.height } : null];
      })
    );
  });

function geometry(rects, label, width) {
  const areas = ['left', 'main', 'bottom', 'right'].filter((name) => rects[name]);
  for (const a of areas) {
    const one = rects[a];
    check(one.x >= 0 && one.x + one.w <= width + 1, `${label}: ${a} sai da janela`);
    for (const b of areas.filter((name) => name > a)) {
      const two = rects[b];
      const overlapX = Math.min(one.x + one.w, two.x + two.w) - Math.max(one.x, two.x);
      const overlapY = Math.min(one.y + one.h, two.y + two.h) - Math.max(one.y, two.y);
      check(overlapX <= 0.5 || overlapY <= 0.5, `${label}: ${a} por cima de ${b}`);
    }
  }
  if (rects.left && rects.left.w > 10) {
    check(rects.left.w >= 170, `${label}: explorador espremido (${rects.left.w})`);
  }
  if (rects.main && rects.right && rects.main.w > 1) {
    check(Math.abs(rects.right.x - (rects.main.x + rects.main.w) - GAP) <= 1.5, `${label}: folga editor|CLI = ${rects.right.x - (rects.main.x + rects.main.w)}`);
  }
  if (rects.right) {
    check(rects.right.w >= MIN_CLI_PX, `${label}: CLI visível ${rects.right.w}`);
    if (rects.cli) {
      check(rects.cli.x >= rects.right.x && rects.cli.x + rects.cli.w <= rects.right.x + rects.right.w + 0.5, `${label}: terminal do CLI cortado na largura`);
      check(rects.cli.y + rects.cli.h <= rects.right.y + rects.right.h + 0.5, `${label}: terminal do CLI cortado na altura`);
    }
  }
}

async function step(page, label, width, action) {
  await action();
  await settle();
  const rects = await measure(page);
  console.log(label.padEnd(34), ['left', 'main', 'bottom', 'right'].map((name) => `${name}=${rects[name] ? Math.round(rects[name].w) : '-'}`).join(' '));
  if (!BASELINE) {
    geometry(rects, label, width);
  }
  if (SHOTS) {
    await page.screenshot({ path: path.join(SHOTS, `${label.replace(/[^a-z0-9]+/gi, '-')}.png`) });
  }
  return rects;
}

const focusEditor = async (page) => {
  await page.locator('#theia-main-content-panel .monaco-editor').first().click();
  await sleep(300);
};

async function dragHandle(page, fromX, toX) {
  await page.mouse.move(fromX, 400);
  await page.mouse.down();
  await page.mouse.move(toX, 400, { steps: 8 });
  await page.mouse.up();
}

/** Só o CLI aberto: o que muda ao lado dele também redimensiona, e a largura do explorador fica. */
async function onlyCliChanges(page, onlyCli) {
  const toggle = () => page.evaluate(() => void window.dispatchEvent(new CustomEvent('bento:toggle-terminal')));
  const fills = (rects, what) => check(Math.abs(rects.right.w - onlyCli.right.w) <= 2, `${what}: CLI com ${rects.right.w}, era ${onlyCli.right.w}`);
  await step(page, '1216 só CLI, terminal ligado', WIDE, toggle);
  fills(await step(page, '1216 só CLI, terminal desligado', WIDE, toggle), 'terminal desligado');
  const collapsed = await step(page, '1216 só CLI, sem explorador', WIDE, () => page.evaluate(() => void window.__shell.collapsePanel('left')));
  check(collapsed.right.w >= onlyCli.right.w + 150, `explorador recolhido: CLI ficou com ${collapsed.right.w}`);
  fills(await step(page, '1216 só CLI, com explorador', WIDE, () => page.evaluate(() => void window.__shell.expandPanel('left'))), 'explorador de volta');
  const before = (await measure(page)).left;
  const edge = before.x + before.w + 1;
  const widened = await step(page, '1216 só CLI, explorador largo', WIDE, () => dragHandle(page, edge, edge + 100));
  check(widened.left.w > before.w + 80, `arrasto do explorador não pegou (${widened.left.w})`);
  const opened = await step(page, '1216 largo e abriu arquivo', WIDE, () => openFile(page));
  check(Math.abs(opened.left.w - widened.left.w) <= 3, `explorador voltou para ${opened.left.w}, era ${widened.left.w}`);
  await run(page, 'core.close.all.main.tabs');
  await settle();
  const wide = (await measure(page)).left;
  await dragHandle(page, wide.x + wide.w + 1, edge);
  await settle();
}

try {
  const page = await open(WIDE);
  await page.evaluate(() => void window.__shell.expandPanel('left'));
  const onlyCli = await step(page, '1216 só o CLI', WIDE, () => showCli(page));
  if (!BASELINE) {
    await onlyCliChanges(page, onlyCli);
  }
  const withFile = await step(page, '1216 arquivo aberto', WIDE, () => openFile(page));
  if (!BASELINE) {
    check(withFile.main?.w >= 479, `editor com ${withFile.main?.w} em 1216`);
    check(onlyCli.right.w > withFile.right.w + 100, 'CLI não ocupou o espaço vazio');
    await step(page, '1216 fechou o arquivo', WIDE, () => run(page, 'core.close.all.main.tabs'));
    await step(page, '1216 reabriu o arquivo', WIDE, () => openFile(page));
  }
  await step(page, '1216 terminal embaixo', WIDE, async () => {
    await focusEditor(page);
    await run(page, 'terminal:new');
    await page.evaluate(() => void window.__shell.expandPanel('bottom'));
  });
  await step(page, '1216 dois terminais', WIDE, () => run(page, 'terminal:new'));
  await step(page, '1216 editor dividido', WIDE, async () => {
    await focusEditor(page);
    await run(page, 'workbench.action.splitEditorRight');
  });
  await step(page, '1216 explorador recolhido', WIDE, () => page.evaluate(() => void window.__shell.collapsePanel('left')));
  await step(page, '1216 explorador aberto', WIDE, () => page.evaluate(() => void window.__shell.expandPanel('left')));
  await step(page, '1216 baixo recolhido', WIDE, () => page.evaluate(() => void window.__shell.collapsePanel('bottom')));
  await step(page, '1216 baixo aberto', WIDE, () => page.evaluate(() => void window.__shell.expandPanel('bottom')));

  // Arrasto do divisor do CLI: vira a largura guardada, e fechar e abrir não encolhe.
  const before = (await measure(page)).right;
  const dragged = await step(page, '1216 arrastou o CLI', WIDE, () => dragHandle(page, before.x - GAP / 2, before.x + 60));
  if (!BASELINE) {
    const saved = await page.evaluate(() => window.__reported.at(-1));
    // O Bento guarda o painel como antes: o que se vê mais a barra de ícones de 48.
    check(saved !== undefined && Math.abs(saved - dragged.right.w - 48) <= 3, `largura avisada ${saved} para ${dragged.right.w} à vista`);
    for (const turn of [1, 2]) {
      await showCli(page, false);
      const again = await step(page, `1216 fechou e abriu o CLI ${turn}`, WIDE, () => showCli(page));
      check(Math.abs(again.right.w - dragged.right.w) <= 2, `CLI reabriu com ${again.right.w}, era ${dragged.right.w}`);
    }
  }
  const noCli = await step(page, '1216 sem o CLI', WIDE, () => showCli(page, false));
  check(BASELINE || noCli.right === null, 'painel do CLI continuou à vista depois de fechar');
  await step(page, '1216 CLI de volta', WIDE, () => showCli(page));
  await step(page, '892 janela estreita', NARROW, () => page.setViewportSize({ width: NARROW, height: HEIGHT }));
  await step(page, '1216 de volta', WIDE, () => page.setViewportSize({ width: WIDE, height: HEIGHT }));
  await page.close();

  const times = [];
  for (let load = 0; load < 5; load++) {
    const fresh = await open(WIDE);
    times.push(await fresh.evaluate(() => window.__ready.ide));
    await fresh.close();
  }
  console.log(`shell pronto (mediana de 5): ${Math.round(times.sort((a, b) => a - b)[2])} ms`);
} finally {
  await browser.close();
  process.kill(-backend.pid, 'SIGKILL');
  execFileSync('tmux', ['-S', socketPath, 'kill-server']);
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}

if (failures.length > 0) {
  annotate(failures.join('\n'));
  console.error(`\n${failures.length} problema(s):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('\nok');
