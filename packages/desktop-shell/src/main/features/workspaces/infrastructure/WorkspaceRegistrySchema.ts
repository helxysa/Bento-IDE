import { WORKSPACE_COLORS } from '@bento/core-domain';
import { z } from 'zod';

export const projectSnapshotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().min(1),
  createdAt: z.string().min(1),
  mainBranches: z.array(z.string().min(1)).readonly().default([]),
  sharedPaths: z.array(z.string().min(1)).readonly().default([]),
  repositorySettings: z
    .record(
      z.object({
        enabled: z.boolean().default(true),
        mainBranches: z.array(z.string().min(1)).readonly().default([])
      })
    )
    .default({})
});

export const workspaceSnapshotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  projects: z.array(projectSnapshotSchema).readonly(),
  createdAt: z.string().min(1),
  // Cor desconhecida (versão futura do Bento) vira "sem cor" em vez de quebrar o registro.
  color: z.enum(WORKSPACE_COLORS).optional().catch(undefined),
  reminders: z.array(z.string()).readonly().optional().catch(undefined)
});

export const workspaceRegistryFileSchema = z.object({
  version: z.literal(1),
  workspaces: z.array(workspaceSnapshotSchema).readonly()
});

export type WorkspaceRegistryFile = z.infer<typeof workspaceRegistryFileSchema>;
