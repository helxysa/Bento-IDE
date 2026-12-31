import { describe, expect, it } from 'vitest';
import { type LiveTmux, ownerOf, type ProcessMark } from './TabProcessOwnership';

const live: LiveTmux = { socket: '/run/bento.sock', serverPid: 100, panes: [{ pane: '%1', session: 'bento_a_claude', pid: 200 }] };
const open = new Set(['bento_a']);
const mark = (changes: Partial<ProcessMark> = {}): ProcessMark => ({
  pid: 300,
  startTime: 1,
  name: 'node',
  tmux: { socket: '/run/bento.sock', serverPid: 100, pane: '%9' },
  tabSession: 'bento_a',
  ...changes
});

describe('de quem é o processo', () => {
  it('marca de aba aberta é da aba; de aba que não existe é fechada', () => {
    expect(ownerOf(mark(), live, open)).toEqual({ kind: 'tab', tabSession: 'bento_a' });
    expect(ownerOf(mark({ tabSession: 'bento_b' }), live, open)).toEqual({ kind: 'closed' });
  });

  it('outro socket ou sem tmux nunca é nosso, mesmo com a marca', () => {
    expect(ownerOf(mark({ tmux: { socket: '/tmp/dev.sock', serverPid: 100, pane: '%1' } }), live, open)).toEqual({ kind: 'foreign' });
    expect(ownerOf(mark({ tmux: null }), live, open)).toEqual({ kind: 'foreign' });
  });

  it('sem a marca, o pane vivo do servidor atual diz a aba', () => {
    const old = mark({ tabSession: null, tmux: { socket: '/run/bento.sock', serverPid: 100, pane: '%1' } });
    expect(ownerOf(old, live, open)).toEqual({ kind: 'tab', tabSession: 'bento_a' });
    expect(ownerOf(old, live, new Set())).toEqual({ kind: 'closed' });
  });

  it('sem a marca e sem pane vivo (ou de servidor antigo) fica não identificado', () => {
    expect(ownerOf(mark({ tabSession: null }), live, open)).toEqual({ kind: 'unidentified' });
    const stale = mark({ tabSession: null, tmux: { socket: '/run/bento.sock', serverPid: 7, pane: '%1' } });
    expect(ownerOf(stale, live, open)).toEqual({ kind: 'unidentified' });
  });
});
