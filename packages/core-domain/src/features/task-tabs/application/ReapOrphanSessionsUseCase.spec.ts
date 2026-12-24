import { describe, expect, it } from 'vitest';
import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { ReapOrphanSessionsUseCase } from './ReapOrphanSessionsUseCase';

const OWN = 'bento_proj_1_ab12';

function harness(sessions: string[]) {
  const alive = [...sessions];
  const repo = { findAll: async () => [{ tmuxSessionName: OWN } as TaskTab] } as unknown as TaskTabRepository;
  const terminal: TerminalSessionGateway = {
    ensureSession: async () => undefined,
    killSession: async (name) => void alive.splice(alive.indexOf(name), 1),
    listSessions: async () => [...alive]
  };
  return { useCase: new ReapOrphanSessionsUseCase(repo, terminal), alive };
}

describe('ReapOrphanSessionsUseCase', () => {
  it('na abertura, aba existente fica só com os 10 terminais de comando mais novos', async () => {
    const { useCase, alive } = harness([OWN, `${OWN}_claude`, ...Array.from({ length: 13 }, (_, i) => `${OWN}_cmd${i + 1}`)]);
    expect(await useCase.execute()).toEqual([`${OWN}_cmd1`, `${OWN}_cmd2`, `${OWN}_cmd3`]);
    expect(alive.filter((name) => name.includes('_cmd'))).toHaveLength(10);
    expect(alive).toContain(`${OWN}_claude`);
  });

  it('sessões de aba que não existe saem inteiras; as de fora do Bento ficam', async () => {
    const { useCase, alive } = harness([OWN, 'bento_velha_2_cd34', 'bento_velha_2_cd34_cmd1', 'pessoal']);
    expect(await useCase.execute()).toEqual(['bento_velha_2_cd34', 'bento_velha_2_cd34_cmd1']);
    expect(alive).toEqual([OWN, 'pessoal']);
  });

  it('com encerramento em lote, as órfãs vão numa chamada só (sem nenhuma: nem chama)', async () => {
    const batches: Array<ReadonlyArray<string>> = [];
    const repo = { findAll: async () => [{ tmuxSessionName: OWN } as TaskTab] } as unknown as TaskTabRepository;
    const sessions = [OWN, 'bento_velha_2_cd34', 'bento_velha_2_cd34_claude'];
    const terminal: TerminalSessionGateway = {
      ensureSession: async () => undefined,
      killSession: async () => { throw new Error('não deveria encerrar uma a uma'); },
      killSessions: async (names) => void batches.push(names),
      listSessions: async () => sessions
    };
    expect(await new ReapOrphanSessionsUseCase(repo, terminal).execute()).toHaveLength(2);
    expect(batches).toEqual([['bento_velha_2_cd34', 'bento_velha_2_cd34_claude']]);
    sessions.splice(1);
    await new ReapOrphanSessionsUseCase(repo, terminal).execute();
    expect(batches).toHaveLength(1);
  });
});
