import { describe, expect, it } from 'vitest';
import {
  BROWSER_DEBUG_PORT_BASE,
  debugPortForTab,
  nextFreeDebugPort,
  normalizeBrowserUrl,
  pageActivityUrl,
  pickScreencastTarget,
  stoppedState
} from './BrowserPreview';

describe('debugPortForTab', () => {
  it('soma o portOffset da aba à base', () => {
    expect(debugPortForTab(0)).toBe(BROWSER_DEBUG_PORT_BASE);
    expect(debugPortForTab(40)).toBe(BROWSER_DEBUG_PORT_BASE + 40);
  });
  it('recusa offset inválido', () => {
    expect(() => debugPortForTab(-1)).toThrow();
    expect(() => debugPortForTab(1.5)).toThrow();
    expect(() => debugPortForTab(20001)).toThrow();
  });
});

describe('pickScreencastTarget', () => {
  it('escolhe a página mais nova e ignora o que não é página', () => {
    const picked = pickScreencastTarget([
      { targetId: 'a', type: 'page', url: 'about:blank' },
      { targetId: 'w', type: 'service_worker', url: 'https://x' },
      { targetId: 'b', type: 'page', url: 'https://app.local' },
      { targetId: 'd', type: 'page', url: 'devtools://devtools' }
    ]);
    expect(picked?.targetId).toBe('b');
  });
  it('sem páginas: null', () => {
    expect(pickScreencastTarget([])).toBeNull();
  });
});

it('stoppedState', () => {
  expect(stoppedState('t1')).toEqual({ tabId: 't1', status: 'stopped', url: null, error: null });
});

describe('normalizeBrowserUrl', () => {
  it('mantém URL com esquema', () => {
    expect(normalizeBrowserUrl(' https://a.com/x ')).toBe('https://a.com/x');
    expect(normalizeBrowserUrl('about:blank')).toBe('about:blank');
  });
  it('localhost com porta vira http; domínio vira https', () => {
    expect(normalizeBrowserUrl('localhost:3000/login')).toBe('http://localhost:3000/login');
    expect(normalizeBrowserUrl('127.0.0.1:5173')).toBe('http://127.0.0.1:5173');
    expect(normalizeBrowserUrl('exemplo.com')).toBe('https://exemplo.com');
  });
  it('vazio ou com espaço: null', () => {
    expect(normalizeBrowserUrl('  ')).toBeNull();
    expect(normalizeBrowserUrl('duas palavras')).toBeNull();
  });
});

describe('pageActivityUrl', () => {
  const page = (url: string) => ({ targetId: 'p', type: 'page', url });

  it('página nova ou navegação para outra URL conta como atividade', () => {
    expect(pageActivityUrl(page('http://localhost:3000/'), undefined)).toBe('http://localhost:3000/');
    expect(pageActivityUrl(page('https://b.dev/'), 'https://a.dev/')).toBe('https://b.dev/');
  });

  it('página em branco, devtools, mesma URL e o que não é página não contam', () => {
    expect(pageActivityUrl(page('about:blank'), undefined)).toBeNull();
    expect(pageActivityUrl(page(''), undefined)).toBeNull();
    expect(pageActivityUrl(page('devtools://devtools/x'), undefined)).toBeNull();
    expect(pageActivityUrl(page('https://a.dev/'), 'https://a.dev/')).toBeNull();
    expect(pageActivityUrl({ targetId: 'w', type: 'service_worker', url: 'https://a.dev/sw.js' }, undefined)).toBeNull();
  });
});

describe('nextFreeDebugPort', () => {
  it('usa a preferida se ninguém tem; senão a próxima livre', () => {
    expect(nextFreeDebugPort(39320, [39300])).toBe(39320);
    expect(nextFreeDebugPort(39320, [39320, 39321, 39300])).toBe(39322);
  });
});
