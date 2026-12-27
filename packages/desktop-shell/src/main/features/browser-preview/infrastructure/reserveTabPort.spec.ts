import { describe, expect, it } from 'vitest';
import { type LazyCdpProxy } from './LazyCdpProxy';
import { listenOnAllowedPort } from './reserveTabPort';

const refused = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));

/** Sistema que nega um bloco de portas, como o Windows com Hyper-V ou WinNAT, ou que as tem ocupadas. */
function systemRefusing(isRefused: (port: number) => boolean, code = 'EACCES') {
  const tried: number[] = [];
  const proxyFor = (port: number) => ({ port, listen: () => (tried.push(port), isRefused(port) ? refused(code) : Promise.resolve()) }) as unknown as LazyCdpProxy;
  return { proxyFor, tried };
}

const ports = (ofOtherTabs: number[] = [], ofLiveClaude: number[] = []) => ({ ofOtherTabs: async () => ofOtherTabs, ofLiveClaude: async () => ofLiveClaude });

describe('porta do navegador que o sistema nega ou outro programa ocupa', () => {
  it('pula o bloco reservado inteiro e as portas de outras abas, e a aba fica com a que abriu', async () => {
    const { proxyFor, tried } = systemRefusing((port) => port >= 39300 && port < 39500);
    const entry = { port: 39320, proxy: null as LazyCdpProxy | null };
    await listenOnAllowedPort(entry, proxyFor, ports([39500, 39502]));
    expect([entry.port, entry.proxy?.port, tried.length]).toEqual([39501, 39501, 181]);
  });

  it('porta livre: uma tentativa, sem perguntar pelas outras abas', async () => {
    const { proxyFor, tried } = systemRefusing(() => false);
    const entry = { port: 39320, proxy: null as LazyCdpProxy | null };
    const unasked = () => Promise.reject(new Error('não devia perguntar'));
    await listenOnAllowedPort(entry, proxyFor, { ofOtherTabs: unasked, ofLiveClaude: unasked });
    expect([entry.port, tried]).toEqual([39320, [39320]]);
  });

  it('ocupada por outro programa: a aba fica com a próxima livre que não é de outra aba', async () => {
    const { proxyFor, tried } = systemRefusing((port) => port <= 39321, 'EADDRINUSE');
    const entry = { port: 39320, proxy: null as LazyCdpProxy | null };
    await listenOnAllowedPort(entry, proxyFor, ports([39322]));
    expect([entry.port, entry.proxy?.port, tried]).toEqual([39323, 39323, [39320, 39321, 39323]]);
  });

  it('ocupada, mas o Claude vivo da aba a chama: segue como erro e tenta a mesma depois', async () => {
    const { proxyFor, tried } = systemRefusing(() => true, 'EADDRINUSE');
    const entry = { port: 39320, proxy: null as LazyCdpProxy | null };
    await expect(listenOnAllowedPort(entry, proxyFor, ports([], [39320]))).rejects.toThrow('EADDRINUSE');
    expect([entry, tried]).toEqual([{ port: 39320, proxy: null }, [39320]]);
  });

  it('outra falha não troca de porta', async () => {
    const { proxyFor, tried } = systemRefusing(() => true, 'EMFILE');
    const entry = { port: 39320, proxy: null as LazyCdpProxy | null };
    await expect(listenOnAllowedPort(entry, proxyFor, ports())).rejects.toThrow('EMFILE');
    expect(tried).toEqual([39320]);
  });

  it('sistema que nega tudo: desiste com um aviso claro', async () => {
    const { proxyFor, tried } = systemRefusing(() => true);
    const entry = { port: 39320, proxy: null as LazyCdpProxy | null };
    await expect(listenOnAllowedPort(entry, proxyFor, ports())).rejects.toThrow('O sistema negou as portas');
    expect(entry.proxy).toBeNull();
    expect(tried.length).toBeLessThanOrEqual(1001);
  });
});
