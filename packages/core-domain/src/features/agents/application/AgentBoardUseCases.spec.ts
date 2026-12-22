import { describe, expect, it } from 'vitest';
import { type Workspace, type WorkspaceRepository } from '../../workspaces';
import { type AgentBoardRepository } from '../domain/AgentBoardPorts';
import { type TaskTabRepository } from '../../task-tabs';
import { LoadAgentBoardUseCase, ReadBoardDigestUseCase, SaveAgentBoardUseCase } from './AgentBoardUseCases';

function workspaces(...ids: string[]): WorkspaceRepository {
  return {
    findAll: async () => [],
    findById: async (id) => (ids.includes(id) ? ({ id } as unknown as Workspace) : null),
    save: async () => undefined,
    delete: async () => undefined
  };
}

function memoryBoards(): AgentBoardRepository & { readonly files: Map<string, string> } {
  const files = new Map<string, string>();
  return {
    files,
    load: async (id) => files.get(id) ?? null,
    save: async (id, scene) => void files.set(id, scene)
  };
}

describe('quadro de agentes por workspace', () => {
  it('workspace sem quadro abre vazio (null)', async () => {
    const load = new LoadAgentBoardUseCase(workspaces('w1'), memoryBoards());
    expect(await load.execute('w1')).toBeNull();
  });

  it('cada workspace lê só o que foi salvo nele', async () => {
    const boards = memoryBoards();
    const repo = workspaces('w1', 'w2');
    await new SaveAgentBoardUseCase(repo, boards).execute('w1', '{"a":1}');
    const load = new LoadAgentBoardUseCase(repo, boards);
    expect(await load.execute('w1')).toBe('{"a":1}');
    expect(await load.execute('w2')).toBeNull();
  });

  it('workspace que não existe: recusa e não grava nada', async () => {
    const boards = memoryBoards();
    const save = new SaveAgentBoardUseCase(workspaces('w1'), boards);
    await expect(save.execute('w9', '{}')).rejects.toThrow('Workspace não encontrado');
    await expect(new LoadAgentBoardUseCase(workspaces('w1'), boards).execute('w9')).rejects.toThrow('Workspace');
    expect(boards.files.size).toBe(0);
  });

  it('quadro em texto pelo workspace ou pela aba, com filtro; aba desconhecida é recusada', async () => {
    const boards = memoryBoards();
    const scene = { type: 'excalidraw', elements: [{ id: 't', type: 'text', text: 'Revisar login', x: 0, y: 0 }, { id: 'u', type: 'text', text: 'Deploy', x: 0, y: 50 }] };
    await boards.save('w1', JSON.stringify(scene));
    const tabs = { findById: async (id: string) => (id === 'aba' ? { workspaceId: 'w1' } : null) } as unknown as TaskTabRepository;
    const digest = new ReadBoardDigestUseCase({ workspaces: workspaces('w1', 'w2'), boards, tabs });
    expect((await digest.forWorkspace('w1')).items).toEqual(['Revisar login', 'Deploy']);
    expect((await digest.forTab('aba', 'deploy')).items).toEqual(['Deploy']);
    expect((await digest.forWorkspace('w2')).items).toEqual([]);
    await expect(digest.forTab('outra')).rejects.toThrow('Aba não encontrada');
  });
});
