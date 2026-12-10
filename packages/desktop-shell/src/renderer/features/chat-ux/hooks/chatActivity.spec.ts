import { describe, expect, it } from 'vitest';
import { type ChatActivity } from '../../../../shared/contracts/chat-ipc';
import { buildActivityRequestId, mergeActivity, parseActivityRequestId } from './chatActivity';

const item = (id: string, state: ChatActivity['state'] = 'running'): ChatActivity => ({
  id,
  kind: 'tool',
  label: 'Lendo',
  detail: 'a.ts',
  state,
  parentId: null
});

describe('chatActivity', () => {
  it('atualiza a ação existente em vez de duplicar e limita o tamanho', () => {
    const merged = mergeActivity([item('1'), item('2')], item('1', 'done'));
    expect(merged.map((a) => `${a.id}:${a.state}`)).toEqual(['1:done', '2:running']);
    const many = Array.from({ length: 70 }, (_, i) => item(String(i))).reduce<ReadonlyArray<ChatActivity>>(
      (acc, a) => mergeActivity(acc, a),
      []
    );
    expect(many).toHaveLength(60);
    expect(many[59]?.id).toBe('69');
  });

  it('ida e volta do requestId liga o evento à aba e ao turno certos', () => {
    expect(parseActivityRequestId(buildActivityRequestId('aba-1', 'turn-9'))).toEqual({
      sessionKey: 'aba-1',
      turnId: 'turn-9'
    });
    expect(parseActivityRequestId('sem-separador')).toBeNull();
  });
});
