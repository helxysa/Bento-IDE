export { GitCliWorktreeAdapter } from './infrastructure/GitCliWorktreeAdapter';
export { TmuxCliSessionAdapter, resolveDefaultTmuxSocketPath } from './infrastructure/TmuxCliSessionAdapter';
export { CLAUDE_SESSION_SUFFIX, ClaudeTerminalLauncher } from './infrastructure/ClaudeTerminalLauncher';
export { JsonFileTaskTabRepository } from './infrastructure/JsonFileTaskTabRepository';
export { type MemorySource, SharedProjectMemory } from './infrastructure/SharedProjectMemory';
export { TheiaBackendProcessManager } from './infrastructure/TheiaBackendProcessManager';
export { LruWebContentsViewPool } from './infrastructure/LruWebContentsViewPool';
export { TaskTabIpcController } from './ipc/TaskTabIpcController';
export { ClaudePanelWidthIpcController } from './ipc/ClaudePanelWidthIpcController';
