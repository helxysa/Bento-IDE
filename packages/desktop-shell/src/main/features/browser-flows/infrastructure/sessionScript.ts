/**
 * Sessão do navegador da aba num processo Node à parte (nunca no main), pelo CDP. O pedido chega pela
 * entrada padrão: `save` grava cookies e localStorage no arquivo (0600) depois de conferir as
 * asserções; `restore` aplica o arquivo, abre a URL do perfil e confere. Cookie nenhum sai daqui:
 * a saída é uma linha JSON só com contagens e ok.
 */
export const SESSION_SCRIPT = String.raw`'use strict';
const fs = require('node:fs');
const [corePath, testPath, endpoint] = process.argv.slice(2);
const AsyncFunction = (async () => undefined).constructor;
const out = (result) => { process.stdout.write(JSON.stringify(result) + '\n'); process.exit(0); };
const firstLine = (error) => String((error && error.message) || error).split('\n')[0].slice(0, 300);

async function passes(page, expect, checks) {
  for (const code of checks || []) {
    try {
      await new AsyncFunction('page', 'expect', code)(page, expect);
    } catch (error) {
      return firstLine(error);
    }
  }
  return null;
}

// Conectado por CDP, o Playwright só conhece origens navegadas nesta conexão: lê as páginas abertas.
async function withOpenOrigins(context, state) {
  for (const open of context.pages()) {
    const origin = /^https?:/.test(open.url()) ? new URL(open.url()).origin : null;
    if (origin && !state.origins.some((item) => item.origin === origin)) {
      const items = await open.evaluate(() => Object.entries(localStorage)).catch(() => []);
      if (items.length > 0) state.origins.push({ origin, localStorage: items.map(([name, value]) => ({ name, value })) });
    }
  }
  return state;
}

async function save(context, page, request, expect) {
  const failed = await passes(page, expect, request.checks);
  if (failed) {
    out({ ok: false, error: failed });
  }
  const state = await withOpenOrigins(context, await context.storageState());
  fs.writeFileSync(request.file, JSON.stringify(state), { mode: 0o600 });
  const url = /^https?:/.test(page.url()) ? page.url() : undefined;
  out({ ok: true, cookies: state.cookies.length, origins: state.origins.length, url });
}

async function restore(context, page, request, expect) {
  await context.setStorageState(JSON.parse(fs.readFileSync(request.file, 'utf8')));
  if (request.url) {
    await page.goto(request.url);
  } else if (/^https?:/.test(page.url())) {
    await page.reload();
  }
  const failed = await passes(page, expect, request.checks);
  out(failed ? { ok: false, error: failed } : { ok: true });
}

async function main() {
  const request = JSON.parse(fs.readFileSync(0, 'utf8'));
  const { chromium } = require(corePath);
  const { expect } = require(testPath);
  const browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages().at(-1) || (await context.newPage());
  page.setDefaultTimeout(15000);
  await (request.action === 'save' ? save : restore)(context, page, request, expect);
}

main().catch((error) => out({ ok: false, error: firstLine(error) }));
`;
