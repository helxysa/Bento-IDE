export {
  TaskTab,
  type TaskTabSnapshot,
  type TaskTabStatus,
  type TaskTabCheckout
} from './domain/TaskTab';
export type {
  EnvironmentGateway,
  EnvironmentRepositoryChoice,
  ProvisionEnvironmentRequest,
  ProvisionEnvironmentResult
} from './domain/EnvironmentGateway';
export { TaskTabTitle } from './domain/TaskTabTitle';
export {
  LruViewSlotPolicy,
  DEFAULT_MAX_ACTIVE_VIEWS,
  LOW_MEMORY_MAX_ACTIVE_VIEWS,
  TIGHT_MEMORY_MAX_ACTIVE_VIEWS,
  viewLimitForAvailableMemory,
  type LruTouchDecision
} from './domain/LruViewSlotPolicy';
export {
  InvalidTaskTabTitleError,
  TaskTabNotFoundError,
  DirtyWorktreeOnCloseError,
  UnsharedCommitsOnCloseError,
  DirtyTabsBlockRemovalError
} from './domain/TaskTabErrors';
export type {
  WorktreeGateway,
  ExistingWorktree,
  ExistingWorktreeFinder,
  ProvisionWorktreeRequest,
  ProvisionWorktreeResult
} from './domain/WorktreeGateway';
export type {
  TerminalSessionGateway,
  EnsureTerminalSessionRequest
} from './domain/TerminalSessionGateway';
export type { TaskTabRepository } from './domain/TaskTabRepository';
export { claudeSessionName, COMMAND_SESSION_LIMIT, commandSessionName, commandSessionsOverLimit, isCommandSessionOf, sessionsOfTab } from './domain/TabSessions';

export { ListProjectTabsUseCase } from './application/ListProjectTabsUseCase';
export { ReapOrphanSessionsUseCase } from './application/ReapOrphanSessionsUseCase';
export {
  RestoreAfterRebootUseCase,
  type CommandRerunner,
  type InterruptedCommandStore,
  type RestoreAfterRebootResult,
  type ScreenSnapshotSource
} from './application/RestoreAfterRebootUseCase';
export {
  canAutoRestart,
  canRerun,
  RUNNING_STATUS,
  snapshotSessionsOfTab,
  type RestorableCommand
} from './domain/RestorePolicy';
export { ReapOrphanEnvironmentsUseCase } from './application/ReapOrphanEnvironmentsUseCase';
export {
  UnlinkSharedPathsUseCase,
  type UnlinkSharedPathsInput,
  type UnlinkSharedPathsOutput
} from './application/UnlinkSharedPathsUseCase';
export { OpenTaskTabUseCase, type OpenTaskTabInput } from './application/OpenTaskTabUseCase';
export {
  SwitchActiveTabUseCase,
  type SwitchActiveTabInput
} from './application/SwitchActiveTabUseCase';
export {
  CloseTaskTabUseCase,
  type CloseTaskTabInput,
  type CloseTaskTabOutput,
  type CloseTaskTabError,
  type CloseTaskTabGateways,
  type TeardownRunner
} from './application/CloseTaskTabUseCase';
export {
  RenameTaskTabUseCase,
  type RenameTaskTabInput,
  type RenameTaskTabError
} from './application/RenameTaskTabUseCase';
export {
  toTaskTabDto,
  type TaskTabDto,
  type TabActivationResult
} from './application/TaskTabDto';
export {
  ReleaseProjectTabsUseCase,
  type ReleaseProjectTabsError
} from './application/ReleaseProjectTabsUseCase';
