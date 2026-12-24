import { ipcRenderer } from 'electron';
import { PROJECT_SKILLS_IPC_CHANNELS, type ProjectSkillsBridgeApi } from '../shared/contracts/project-skills-ipc';

/** `window.bentoApi.projectSkills`: só o id da aba e o nome da skill vão ao main. */
export function projectSkillsBridge(): ProjectSkillsBridgeApi {
  return {
    get: (tabId) => ipcRenderer.invoke(PROJECT_SKILLS_IPC_CHANNELS.GET, { tabId }),
    install: (tabId, name) => ipcRenderer.invoke(PROJECT_SKILLS_IPC_CHANNELS.INSTALL, name === null ? { tabId } : { tabId, name }),
    remove: (tabId, name) => ipcRenderer.invoke(PROJECT_SKILLS_IPC_CHANNELS.REMOVE, { tabId, name }),
    decline: (tabId) => ipcRenderer.invoke(PROJECT_SKILLS_IPC_CHANNELS.DECLINE, { tabId })
  };
}
