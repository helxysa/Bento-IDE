import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  type SlashAutocompleteItem,
  type WorkspaceMentionCandidate
} from '../../../shared/contracts/chat-ipc';
import { scorePath } from '../../../shared/search/fuzzyScore';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'out',
  'dist',
  'lib',
  'src-gen',
  '.vite',
  'test-results',
  'coverage',
  '.next'
]);

const MAX_SCAN_DEPTH = 10;
const MAX_SCAN_ENTRIES = 30_000;
const MAX_RESULTS = 50;
const SCAN_CACHE_TTL_MS = 5_000;

const scanCache = new Map<string, { at: number; entries: WorkspaceMentionCandidate[] }>();

async function scanWithCache(workspaceDirectory: string): Promise<WorkspaceMentionCandidate[]> {
  const cached = scanCache.get(workspaceDirectory);
  if (cached && Date.now() - cached.at < SCAN_CACHE_TTL_MS) {
    return cached.entries;
  }
  const entries: WorkspaceMentionCandidate[] = [];
  await collectEntriesRecursive(workspaceDirectory, workspaceDirectory, 0, entries);
  scanCache.set(workspaceDirectory, { at: Date.now(), entries });
  return entries;
}

const BUILTIN_CLAUDE_COMMANDS: ReadonlyArray<SlashAutocompleteItem> = [
  { id: 'cmd-usage', trigger: '/usage', kind: 'command', description: 'Consultar plano, tier e uso da conta Claude ativa' },
  { id: 'cmd-compact', trigger: '/compact', kind: 'command', description: 'Compactar e resumir o histórico de contexto do chat' },
  { id: 'cmd-clear', trigger: '/clear', kind: 'command', description: 'Limpar todos os turnos da conversa atual' },
  { id: 'cmd-review', trigger: '/review', kind: 'command', description: 'Solicitar revisão detalhada das alterações atuais' },
  { id: 'cmd-plan', trigger: '/plan', kind: 'command', description: 'Estruturar um plano passo a passo antes de editar código' },
  { id: 'cmd-init', trigger: '/init', kind: 'command', description: 'Analisar arquitetura e convenções do projeto atual' },
  { id: 'cmd-doctor', trigger: '/doctor', kind: 'command', description: 'Diagnosticar configuração e saúde do ambiente' }
];

async function collectEntriesRecursive(
  rootDir: string,
  currentDir: string,
  depth: number,
  acc: WorkspaceMentionCandidate[]
): Promise<void> {
  if (depth > MAX_SCAN_DEPTH || acc.length >= MAX_SCAN_ENTRIES) {
    return;
  }
  let entries;
  try {
    entries = await fs.readdir(currentDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (acc.length >= MAX_SCAN_ENTRIES) {
      break;
    }
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      const fullPath = path.join(currentDir, entry.name);
      const rel = `${path.relative(rootDir, fullPath).replace(/\\/g, '/')}/`;
      acc.push({ kind: 'folder', relativePath: rel });
      await collectEntriesRecursive(rootDir, fullPath, depth + 1, acc);
    } else if (entry.isFile()) {
      const fullPath = path.join(currentDir, entry.name);
      const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      acc.push({ kind: 'file', relativePath: rel });
    }
  }
}

export async function scanWorkspaceEntries(
  workspaceDirectory: string,
  rawQuery: string
): Promise<ReadonlyArray<WorkspaceMentionCandidate>> {
  const all = await scanWithCache(workspaceDirectory);
  const query = rawQuery.trim().replace(/^@+/, '');

  const scored: Array<{ item: WorkspaceMentionCandidate; score: number }> = [];
  for (const item of all) {
    const score = scorePath(query, item.relativePath);
    if (score !== null) {
      scored.push({ item, score });
    }
  }

  return scored
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.item.relativePath.split('/').length - b.item.relativePath.split('/').length ||
        a.item.relativePath.localeCompare(b.item.relativePath)
    )
    .slice(0, MAX_RESULTS)
    .map((entry) => entry.item);
}

function extractFirstDescriptionLine(markdown: string, fallback: string): string {
  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('description:')) {
      return line.replace(/^description:\s*/, '').replace(/^["']|["']$/g, '').slice(0, 110);
    }
  }
  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trim();
    if (line.length > 0 && !line.startsWith('---') && !line.startsWith('#')) {
      return line.slice(0, 110);
    }
  }
  return fallback;
}

async function readSkillsFromDirectory(
  skillsDir: string,
  sourceLabel: string
): Promise<SlashAutocompleteItem[]> {
  let entries;
  try {
    entries = await fs.readdir(skillsDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const found: SlashAutocompleteItem[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const skillMd = path.join(skillsDir, entry.name, 'SKILL.md');
      try {
        const raw = await fs.readFile(skillMd, 'utf-8');
        found.push({
          id: `skill-${sourceLabel}-${entry.name}`,
          trigger: `/${entry.name}`,
          kind: 'skill',
          description: extractFirstDescriptionLine(raw, `Skill (${sourceLabel})`),
          skillPath: skillMd
        });
      } catch {
        // ignore folder without SKILL.md
      }
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      const slug = entry.name.replace(/\.md$/i, '');
      const cmdPath = path.join(skillsDir, entry.name);
      try {
        const raw = await fs.readFile(cmdPath, 'utf-8');
        found.push({
          id: `cmdfile-${sourceLabel}-${slug}`,
          trigger: `/${slug}`,
          kind: 'skill',
          description: extractFirstDescriptionLine(raw, `Comando pessoal (${sourceLabel})`),
          skillPath: cmdPath
        });
      } catch {
        // ignore unreadable file
      }
    }
  }
  return found;
}

export async function scanSlashCommandsAndSkills(
  workspaceDirectory: string
): Promise<ReadonlyArray<SlashAutocompleteItem>> {
  const home = os.homedir();
  const candidateRoots: ReadonlyArray<readonly [string, string]> = [
    [path.join(workspaceDirectory, '.claude', 'skills'), 'projeto'],
    [path.join(workspaceDirectory, '.claude', 'commands'), 'projeto'],
    [path.join(workspaceDirectory, '.agents', 'skills'), 'projeto'],
    [path.join(home, '.claude', 'skills'), 'pessoal'],
    [path.join(home, '.claude', 'commands'), 'pessoal'],
    [path.join(home, '.agents', 'skills'), 'pessoal'],
    [path.join(home, '.gemini', 'config', 'skills'), 'pessoal']
  ];

  const seenTriggers = new Set(BUILTIN_CLAUDE_COMMANDS.map((item) => item.trigger));
  const merged: SlashAutocompleteItem[] = [...BUILTIN_CLAUDE_COMMANDS];

  for (const [dirPath, label] of candidateRoots) {
    const discovered = await readSkillsFromDirectory(dirPath, label);
    for (const item of discovered) {
      if (!seenTriggers.has(item.trigger)) {
        seenTriggers.add(item.trigger);
        merged.push(item);
      }
    }
  }

  return merged;
}
