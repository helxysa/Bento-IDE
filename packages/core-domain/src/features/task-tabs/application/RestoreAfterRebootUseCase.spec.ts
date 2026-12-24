import { describe, expect, it, vi } from 'vitest';
import { type RestorableCommand } from '../domain/RestorePolicy';
import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type EnsureTerminalSessionRequest, type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { RestoreAfterRebootUseCase } from './RestoreAfterRebootUseCase';

const TAB = 'bento_proj_1_ab12';

function harness(sessions: string[], records: RestorableCommand[]) {
  const tab = { id: 'tab-1', tmuxSessionName: TAB, workspaceDirectory: '/proj', index: 1, portOffset: 0 } as TaskTab;
  const repo = { findAll: async () => [tab] } as unknown as TaskTabRepository;
  const created: EnsureTerminalSessionRequest[] = [];
  const terminal: TerminalSessionGateway = {
    ensureSession: async (request) => void created.push(request),
    killSession: async () => undefined,
    listSessions: async () => sessions
  };
  const snapshots = {
    list: async () => [
      { sessionName: TAB, file: '/snap/base.txt' },
      { sessionName: `${TAB}_cmd2`, file: '/snap/cmd2.txt' },
      { sessionName: `${TAB}_claude`, file: '/snap/claude.txt' }
    ]
  };
  const settle = vi.fn(async () => undefined);
  const rerun = vi.fn(async () => true);
  const useCase = new RestoreAfterRebootUseCase(repo, { terminal, snapshots, commands: { list: async () => records, settle }, rerunner: { rerun } });
  return { useCase, created, settle, rerun };
}

const RECORDS: RestorableCommand[] = [
  { id: 'dev', command: 'npm run dev', cwd: '/proj', status: 'rodando', autoRestart: true },
  { id: 'mig', command: 'npx prisma migrate dev', cwd: '/proj', status: 'rodando', autoRestart: true },
  { id: 'watch', command: 'yarn watch', cwd: '/proj', status: 'rodando' },
  { id: 'old', command: 'ls', cwd: '/proj', status: 'ok' }
];

describe('RestoreAfterRebootUseCase', () => {
  it('depois do reinício: telas voltam pela foto (sem o Claude), interrompidos marcados e só o seguro e marcado religa', async () => {
    const { useCase, created, settle, rerun } = harness([], RECORDS);
    expect(await useCase.execute({ enabled: true })).toEqual({ rebooted: true, screens: 2, interrupted: 3, restarted: 1 });
    expect(created.map((request) => [request.sessionName, request.replayFile, request.keepOutputOnExit])).toEqual([
      [TAB, '/snap/base.txt', undefined],
      [`${TAB}_cmd2`, '/snap/cmd2.txt', true]
    ]);
    expect(settle).toHaveBeenCalledWith('tab-1', ['dev', 'mig', 'watch'], 'desligado');
    expect(rerun.mock.calls.map(([, command]) => command.id)).toEqual(['dev']);
  });

  it('sem reinício (o app só fechou): nenhuma sessão é criada nem comando roda; quem ficou rodando perde o status', async () => {
    const { useCase, created, settle, rerun } = harness([TAB, `${TAB}_claude`], RECORDS);
    expect(await useCase.execute({ enabled: true })).toMatchObject({ rebooted: false, screens: 0, restarted: 0 });
    expect(created).toEqual([]);
    expect(rerun).not.toHaveBeenCalled();
    expect(settle).toHaveBeenCalledWith('tab-1', ['dev', 'mig', 'watch'], 'fim');
  });

  it('comando do terminal comum (R71): sem reinício segue rodando; com reinício vira desligado e nunca religa sozinho', async () => {
    const typed: RestorableCommand[] = [{ id: 'term', command: 'yarn dev', cwd: '/proj', status: 'rodando', origin: 'terminal' }];
    const alive = harness([TAB], typed);
    await alive.useCase.execute({ enabled: true });
    expect(alive.settle).not.toHaveBeenCalled();
    const rebooted = harness([], typed);
    expect(await rebooted.useCase.execute({ enabled: true })).toMatchObject({ interrupted: 1, restarted: 0 });
    expect(rebooted.settle).toHaveBeenCalledWith('tab-1', ['term'], 'desligado');
    expect(rebooted.rerun).not.toHaveBeenCalled();
  });

  it('com a opção desligada em Ferramentas: só a lista de interrompidos, sem tela nem religar', async () => {
    const { useCase, created, rerun, settle } = harness([], RECORDS);
    expect(await useCase.execute({ enabled: false })).toEqual({ rebooted: true, screens: 0, interrupted: 3, restarted: 0 });
    expect(created).toEqual([]);
    expect(rerun).not.toHaveBeenCalled();
    expect(settle).toHaveBeenCalledWith('tab-1', ['dev', 'mig', 'watch'], 'desligado');
  });
});
