import { useCallback, useEffect, useState } from 'react';
import { type ProjectSkillsDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';

export interface ProjectSkillsState {
  readonly skills: ProjectSkillsDto | null;
  readonly error: string | null;
  /** Nome da skill em andamento ('*' = todas, 'decline' = guardando "Nunca"). */
  readonly pending: string | null;
  /** Alguma skill entrou ou mudou agora: o Claude já aberto só a vê depois de reabrir. */
  readonly changed: boolean;
  readonly clearChanged: () => void;
  readonly install: (name: string | null) => void;
  readonly remove: (name: string) => void;
  readonly decline: () => void;
}

/**
 * Skills do Bento no projeto da aba ativa. A leitura já atualiza sozinha o que está intocado (e
 * instala tudo se a opção de Ferramentas estiver ligada); só o id da aba e o nome vão ao main.
 */
export function useProjectSkills(tabId: string | null): ProjectSkillsState {
  const [skills, setSkills] = useState<ProjectSkillsDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);

  const apply = useCallback((response: IpcResponse<ProjectSkillsDto>) => {
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setError(null);
    setSkills(response.data);
    if (response.data.changedNow.length > 0) {
      setChanged(true);
    }
  }, []);

  useEffect(() => {
    if (!tabId) {
      return undefined;
    }
    let cancelled = false;
    void window.bentoApi.projectSkills.get(tabId).then((response) => !cancelled && apply(response));
    return () => {
      cancelled = true;
    };
  }, [tabId, apply]);

  const run = useCallback(
    (key: string, call: (id: string) => Promise<IpcResponse<ProjectSkillsDto>>) => {
      if (!tabId) {
        return;
      }
      setPending(key);
      void call(tabId)
        .then(apply)
        .finally(() => setPending(null));
    },
    [tabId, apply]
  );

  const { projectSkills } = window.bentoApi;
  return {
    skills,
    error,
    pending,
    changed,
    clearChanged: useCallback(() => setChanged(false), []),
    install: (name) => run(name ?? '*', (id) => projectSkills.install(id, name)),
    remove: (name) => run(name, (id) => projectSkills.remove(id, name)),
    decline: () => run('decline', (id) => projectSkills.decline(id))
  };
}
