/**
 * Mexe na aba ativa do navegador num processo Node à parte (nunca no main): conecta pelo CDP, faz uma
 * coisa só (`click` com diagnóstico, `viewport` ou `scroll`) e imprime uma linha JSON. Não fecha o navegador.
 *
 * Clique: tenta o normal com tempo curto; se falhar, olha o elemento (visível, habilitado, na tela, o
 * que está no ponto central, animações) e aplica o contorno certo, dizendo qual usou.
 */
export const PAGE_PROBE_SCRIPT = String.raw`'use strict';
const [corePath, endpoint, requestJson] = process.argv.slice(2);
const QUICK_MS = 2000;
const WAIT_ANIMATION_MS = 5000;
const out = (result) => { process.stdout.write(JSON.stringify(result) + '\n'); process.exit(0); };
const firstLine = (error) => String((error && error.message) || error).split('\n')[0].slice(0, 200);

function locate(page, request) {
  const target = request.target;
  const exact = request.exact === true;
  const base = target.role
    ? page.getByRole(target.role, target.name ? { name: target.name, exact } : {})
    : target.text ? page.getByText(target.text, { exact }) : page.locator(target.selector);
  return typeof request.nth === 'number' ? base.nth(request.nth) : base;
}

// Roda na página: fatos do elemento agora.
function inspect(el) {
  const describe = (node) => {
    const id = node.id ? '#' + node.id : '';
    const classes = Array.from(node.classList).slice(0, 3).map((name) => '.' + name).join('');
    const role = node.getAttribute('role');
    const text = (node.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const style = getComputedStyle(node);
    const clear = Number(style.opacity) < 0.1 || style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent';
    return node.tagName.toLowerCase() + id + classes + (role ? ' [role=' + role + ']' : '') + (text ? ' "' + text + '"' : '') + (clear ? ' (transparente)' : '');
  };
  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const inViewport = rect.width > 0 && rect.height > 0 && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
  const hit = inViewport ? document.elementFromPoint(x, y) : null;
  const related = (target) => target && target.nodeType === 1 && (target === el || target.contains(el) || el.contains(target));
  const animations = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && related(a.effect.target));
  const infinite = animations.some((a) => a.effect.getComputedTiming().iterations === Infinity);
  const names = animations.slice(0, 3).map((a) => a.animationName || a.transitionProperty || 'animação');
  return {
    visible: typeof el.checkVisibility === 'function' ? el.checkVisibility({ visibilityProperty: true }) : rect.width > 0,
    disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
    inViewport,
    hit: !hit ? null : hit === el || el.contains(hit) ? 'self' : describe(hit),
    animating: names.length ? names.join(', ') + (infinite ? ' (infinita)' : '') : null,
    infinite
  };
}

// Roda na página: espera as animações finitas do elemento (e dos pais e filhos) acabarem.
function waitAnimations(el, ms) {
  const related = (target) => target && target.nodeType === 1 && (target === el || target.contains(el) || el.contains(target));
  const finite = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && related(a.effect.target) && a.effect.getComputedTiming().iterations !== Infinity);
  return Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => undefined))), new Promise((resolve) => setTimeout(resolve, ms))]);
}

const tryClick = (locator, extra) => locator.click(Object.assign({ timeout: QUICK_MS }, extra)).then(() => true, () => false);

async function domClick(locator, facts, failure) {
  await locator.evaluate((el) => el.click());
  const covering = facts.hit && facts.hit !== 'self' ? facts.hit : undefined;
  const reason = covering
    ? 'Clique por DOM: um usuário real talvez não conseguisse clicar (algo por cima).'
    : 'Clique por DOM: o clique normal falhou (' + failure + ').';
  return { clicked: true, method: 'dom', reason, covering, animating: facts.animating || undefined };
}

// Depois do clique normal falhar: diagnóstico e contorno.
async function recover(locator, mode, failure) {
  let facts = await locator.evaluate(inspect).catch(() => null);
  if (!facts) return { clicked: false, reason: 'O elemento sumiu da página. Playwright: ' + failure };
  if (!facts.visible) return { clicked: false, reason: 'Elemento invisível (display, visibility ou tamanho zero). Playwright: ' + failure };
  if (facts.disabled) return { clicked: false, reason: 'Elemento desabilitado.' };
  if (!facts.inViewport) {
    await locator.scrollIntoViewIfNeeded({ timeout: QUICK_MS }).catch(() => undefined);
    if (await tryClick(locator)) return { clicked: true, method: 'after-scroll', reason: 'Estava fora da tela; rolei até ele.' };
    facts = await locator.evaluate(inspect);
  }
  if (facts.animating && !facts.infinite) {
    await locator.evaluate(waitAnimations, WAIT_ANIMATION_MS);
    if (await tryClick(locator)) return { clicked: true, method: 'after-wait', reason: 'A página estava animando; esperei a animação acabar.', animating: facts.animating };
    facts = Object.assign(await locator.evaluate(inspect), { animating: facts.animating });
  }
  if (facts.infinite && facts.hit === 'self' && (await tryClick(locator, { force: true }))) {
    return { clicked: true, method: 'forced', reason: 'Animação sem fim: cliquei como usuário sem esperar o elemento parar.', animating: facts.animating };
  }
  if (mode === 'real') {
    const covering = facts.hit && facts.hit !== 'self' ? facts.hit : undefined;
    return { clicked: false, reason: (covering ? 'Algo por cima do elemento. ' : '') + 'Playwright: ' + failure, covering, animating: facts.animating || undefined };
  }
  return domClick(locator, facts, failure);
}

async function click(page, request) {
  const locator = locate(page, request);
  let matches = await locator.count();
  if (matches === 0) {
    await locator.first().waitFor({ state: 'attached', timeout: QUICK_MS }).catch(() => undefined);
    matches = await locator.count();
  }
  if (matches === 0) return { clicked: false, matches, reason: 'Nenhum elemento bate com o alvo.' };
  if (matches > 1) return { clicked: false, matches, reason: matches + ' elementos batem com o alvo; use role + name, exact ou um seletor único.' };
  if (request.mode === 'dom') {
    await locator.evaluate((el) => el.click());
    return { clicked: true, method: 'dom', reason: 'Clique por DOM pedido (mode: dom).' };
  }
  try {
    await locator.click({ timeout: QUICK_MS });
    return { clicked: true, method: 'normal' };
  } catch (error) {
    return recover(locator, request.mode, firstLine(error));
  }
}

// Roda na página: rola o documento ou, se ele não rola (app de página única), o maior bloco que rola.
function scrollOnPage(request) {
  const root = document.scrollingElement || document.documentElement;
  const rolls = (el) => el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY);
  let box = root;
  if (root.scrollHeight <= innerHeight + 2) {
    const inner = Array.from(document.querySelectorAll('*')).filter(rolls).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth);
    box = inner[0] || root;
  }
  if (request.to === 'top') box.scrollTop = 0;
  else if (request.to === 'bottom') box.scrollTop = box.scrollHeight;
  else if (typeof request.pixels === 'number') box.scrollTop += request.pixels;
  const height = box === root ? innerHeight : box.clientHeight;
  return { scrollY: Math.round(box.scrollTop), scrollHeight: box.scrollHeight, viewportHeight: height, atBottom: box.scrollTop + height >= box.scrollHeight - 2, container: box === root ? 'page' : box.tagName.toLowerCase() };
}

async function scroll(page, request) {
  if (request.text) {
    const target = page.getByText(request.text).first();
    const found = (await target.count()) > 0;
    if (found) await target.scrollIntoViewIfNeeded({ timeout: QUICK_MS }).catch(() => undefined);
    return Object.assign(await page.evaluate(scrollOnPage, {}), { found });
  }
  const position = await page.evaluate(scrollOnPage, request);
  await page.waitForTimeout(200);
  return position;
}

async function main() {
  const { chromium } = require(corePath);
  const request = JSON.parse(requestJson);
  const browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0] || (await browser.newContext());
  const pages = context.pages();
  const page = pages.at(-1) || (await context.newPage());
  if (request.action === 'viewport') {
    const view = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
    out(Object.assign(view, { pages: pages.length, url: page.url() }));
  }
  if (request.action === 'scroll') {
    out(Object.assign(await scroll(page, request), { url: page.url() }));
  }
  const result = await click(page, request);
  out(Object.assign(result, { url: page.url() }));
}

main().catch((error) => out({ clicked: false, reason: firstLine(error) }));
`;
