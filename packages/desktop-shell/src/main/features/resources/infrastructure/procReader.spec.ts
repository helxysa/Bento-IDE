import { describe, expect, it } from 'vitest';
import { parseEnviron, parseSockets, parseStat } from './procReader';

describe('leitura de /proc', () => {
  it('lê o stat mesmo com espaço e parêntese no nome', () => {
    const fields = ['S', '7', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '4242', '0', '3'];
    expect(parseStat(12, `12 (tmux: (x)) ${fields.join(' ')}`)).toEqual({ pid: 12, ppid: 7, startTime: 4242, name: 'tmux: (x)', rssBytes: 3 * 4096, state: 'S' });
    expect(parseStat(12, 'lixo')).toBeNull();
  });

  it('do ambiente tira só a marca do tmux e da aba (R18)', () => {
    const environ = 'SECRET=x\0PORT=3333\0TMUX=/run/b.sock,100,0\0TMUX_PANE=%4\0BENTO_TAB_SESSION=bento_a\0';
    expect(parseEnviron(environ)).toEqual({ tmux: { socket: '/run/b.sock', serverPid: 100, pane: '%4' }, tabSession: 'bento_a', port: 3333 });
    expect(parseEnviron('PATH=/bin\0')).toEqual({ tmux: null, tabSession: null, port: null });
    expect(parseEnviron('PORT=abc\0').port).toBeNull();
  });

  it('separa quem escuta de quem está conectado nesta máquina', () => {
    const line = (local: string, remote: string, state: string, inode: number) =>
      `   0: ${local} ${remote} ${state} 00000000:00000000 00:00000000 00000000  1000        0 ${inode} 1`;
    const sockets = parseSockets(
      [
        'sl local_address rem_address st',
        line('0100007F:0D05', '00000000:0000', '0A', 11),
        line('0100007F:C350', '0100007F:0D05', '01', 12),
        line('0100007F:C351', '08080808:01BB', '01', 13)
      ].join('\n')
    );
    expect([...sockets.listening]).toEqual([[11, 3333]]);
    expect([...sockets.connected]).toEqual([[12, 3333]]);
  });
});
