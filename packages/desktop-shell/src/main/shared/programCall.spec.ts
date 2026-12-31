import { describe, expect, it } from 'vitest';
import { locatedCall, programCall } from './programCall';

describe('programCall', () => {
  it('executável abre direto, com os argumentos como vieram', () => {
    expect(programCall('/usr/bin/claude', ['-p', 'a "b"'])).toEqual({ program: '/usr/bin/claude', args: ['-p', 'a "b"'] });
    expect(programCall('C:\\x\\claude.exe', [])).toEqual({ program: 'C:\\x\\claude.exe', args: [] });
  });

  it('script instalado pelo npm abre pelo Node da máquina', () => {
    expect(programCall('C:\\npm\\cli.js', ['--version'])).toEqual({ program: 'node', args: ['C:\\npm\\cli.js', '--version'] });
  });
});

describe('locatedCall', () => {
  it('o que vai para o spawn tem sempre o caminho completo', async () => {
    const programs = { find: async (name: string) => `/achado/${name}` };
    expect(await locatedCall(programs, 'cli.js', ['-p'])).toEqual({ program: '/achado/node', args: ['cli.js', '-p'] });
    expect(await locatedCall(programs, process.execPath, ['-p'])).toEqual({ program: process.execPath, args: ['-p'] });
  });

  it('programa que não existe é erro, nunca o nome sozinho', async () => {
    await expect(locatedCall({ find: async () => null }, 'cli.js', [])).rejects.toThrow('O programa "node" não foi encontrado nesta máquina.');
  });
});
