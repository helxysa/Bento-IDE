import { z } from 'zod';

export const taskTabSnapshotSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  index: z.number().int().positive(),
  status: z.enum(['active', 'background', 'hibernated']),
  workspaceDirectory: z.string().min(1),
  branchName: z.string().nullable(),
  baseBranch: z.string().nullable().default(null),
  isRootTab: z.boolean(),
  keepsWorktree: z.boolean().optional(),
  tmuxSessionName: z.string().min(1),
  portOffset: z.number().int().nonnegative(),
  createdAt: z.string().min(1),
  checkouts: z
    .array(
      z.object({
        repositoryPath: z.string().min(1),
        directory: z.string().min(1),
        branchName: z.string().min(1),
        baseBranch: z.string().nullable()
      })
    )
    .readonly()
    .default([]),
  repositories: z
    .array(z.object({ repositoryPath: z.string().min(1), baseBranch: z.string().nullable() }))
    .readonly()
    .optional()
});

export const taskTabRegistryFileSchema = z.object({
  version: z.literal(1),
  tabs: z.array(taskTabSnapshotSchema).readonly()
});

export type TaskTabRegistryFile = z.infer<typeof taskTabRegistryFileSchema>;
