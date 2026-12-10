import { z } from 'zod';

export const claudeAccountSnapshotSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  authKind: z.enum(['oauth_cli', 'api_token']),
  configDir: z.string().nullable(),
  defaultModel: z.string().min(1),
  createdAt: z.string().min(1)
});

export const activeSessionRecordSchema = z.object({
  workspaceId: z.string().min(1),
  accountId: z.string().nullable(),
  model: z.string().min(1)
});

export const claudeAccountsFileSchema = z.object({
  version: z.literal(1),
  accounts: z.array(claudeAccountSnapshotSchema).readonly(),
  workspaceDefaults: z.record(z.string(), z.string()),
  activeSession: activeSessionRecordSchema.nullable().optional()
});

export const encryptedVaultFileSchema = z.object({
  version: z.literal(1),
  entries: z.record(z.string(), z.string())
});

export type ClaudeAccountsFile = z.infer<typeof claudeAccountsFileSchema>;
export type EncryptedVaultFile = z.infer<typeof encryptedVaultFileSchema>;
