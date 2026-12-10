import { z } from 'zod';

export const listSchema = z.object({ projectId: z.string().min(1) });
export const openSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  projectRootPath: z.string().min(1),
  title: z.string().optional(),
  baseBranch: z.string().min(1).optional(),
  sharedPaths: z.array(z.string().min(1)).max(100).optional()
});
export const switchSchema = z.object({ tabId: z.string().min(1) });
export const unlinkSchema = z.object({
  projectId: z.string().min(1),
  projectRootPath: z.string().min(1),
  paths: z.array(z.string().min(1)).max(100)
});
export const automaticSharesSchema = z.object({ projectRootPath: z.string().min(1) });

export const closeSchema = z.object({
  tabId: z.string().min(1),
  force: z.boolean().optional()
});
export const renameSchema = z.object({
  tabId: z.string().min(1),
  title: z.string()
});
export const rightInsetSchema = z.object({
  widthPx: z.number().min(0).max(2400)
});
export const runCommandSchema = z.object({ command: z.string().min(1).max(4000), execute: z.boolean().optional() });

export const claudeTerminalSchema = z.object({
  visible: z.boolean(),
  restart: z.boolean().optional(),
  widthPx: z.number().min(280).max(2400),
  tab: z.object({
    tabId: z.string().min(1),
    tmuxSessionName: z.string().min(1).max(160),
    workspaceDirectory: z.string().min(1),
    index: z.number().int().min(1),
    portOffset: z.number().int().min(0)
  })
});

export const openFileSchema = z.object({
  workspaceDirectory: z.string().min(1),
  reference: z.string().min(1)
});
