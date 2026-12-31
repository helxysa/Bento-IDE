import { describe, expect, it } from 'vitest';
import { locateDocker } from './dockerBinary';

const only = (...files: string[]) => (file: string) => files.includes(file);

describe('locateDocker', () => {
  it('Linux: o nome, que só é procurado no PATH', () => {
    expect(locateDocker('linux', {}, () => true)).toBe('docker');
  });

  it('Windows: docker.exe da pasta que está no PATH, nunca o da pasta atual', () => {
    const env = { Path: '.;ferramentas;"C:\\Meus Programas\\Docker";C:\\outro' };
    const found = only('docker.exe', '.\\docker.exe', 'ferramentas\\docker.exe', 'C:\\Meus Programas\\Docker\\docker.exe');
    expect(locateDocker('win32', env, found)).toBe('C:\\Meus Programas\\Docker\\docker.exe');
  });

  it('Windows: sem Docker, ainda um caminho completo, para o do repositório não abrir no lugar', () => {
    expect(locateDocker('win32', { ProgramFiles: 'D:\\Programas' }, () => false)).toBe('D:\\Programas\\Docker\\Docker\\resources\\bin\\docker.exe');
    expect(locateDocker('win32', {}, () => false)).toBe('C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe');
  });
});
