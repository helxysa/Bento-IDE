import fs from 'node:fs';
import { type ClaudeTerminalLauncherDeps, type ClaudeTerminalTab } from './claudeLauncherTypes';

const SESSION_NAME_PATTERN = /^bento_[A-Za-z0-9_.-]{1,120}$/;

/** Confere a aba antes de mexer no tmux e devolve o binário do Claude. */
export async function claudeBinFor(tab: ClaudeTerminalTab, findClaudeBinary: ClaudeTerminalLauncherDeps['findClaudeBinary']): Promise<string> {
  if (!SESSION_NAME_PATTERN.test(tab.tmuxSessionName)) {
    throw new Error('Nome de sessão da aba inválido para o terminal do Claude.');
  }
  if (!fs.existsSync(tab.workspaceDirectory)) {
    throw new Error(`Pasta da aba não encontrada: "${tab.workspaceDirectory}".`);
  }
  const claudeBin = await findClaudeBinary();
  if (!claudeBin) {
    throw new Error('Claude Code CLI ("claude") não encontrado. Instale @anthropic-ai/claude-code.');
  }
  return claudeBin;
}
