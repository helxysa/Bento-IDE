import { singleQuote } from '../../code-review';

/**
 * Terminal de um comando: mostra o arquivo de espelho enquanto ele cresce; quando o Bento grava
 * `<arquivo>.done` (o comando acabou), mostra o fim, apaga os dois e sai: o tmux deixa a saída na
 * tela sem processo nenhum (`keepOutputOnExit`). Em segundo plano o `.done` nunca chega: a saída
 * segue até a pessoa fechar o terminal.
 */
export const MIRROR_TERMINAL_SCRIPT = `f="$1"
tail -n +1 -f "$f" 2>/dev/null &
t=$!
while [ ! -e "$f.done" ]; do sleep 0.2; done
sleep 0.4
kill "$t" 2>/dev/null
wait "$t" 2>/dev/null
cat "$f.done"
rm -f "$f" "$f.done"
`;

/**
 * Hook do Bash que só avisa o Bento (comando, pasta e, no fim, o que o Claude recebeu). Nunca
 * muda o comando nem responde nada: sai sempre com 0, sem saída. O token vai num arquivo 0600
 * (`-H @arquivo`), fora da linha de comando e do ambiente.
 */
export function buildCommandHookCommand(url: string, headerFile: string): string {
  return [
    `curl -s -m 2 -o /dev/null -H @${singleQuote(headerFile)} -H 'Content-Type: application/json' --data-binary @- ${singleQuote(url)} >/dev/null 2>&1`,
    'exit 0'
  ].join('; ');
}

export type HookEntries = Record<string, ReadonlyArray<Record<string, unknown>>>;

/** PostToolUse das ferramentas do bento-browser: medição e captura dos passos para `save_flow`. */
export function browserToolHookEntries(url: string, headerFile: string): HookEntries {
  return { PostToolUse: [{ matcher: 'mcp__bento-browser__.*', hooks: [{ type: 'command', command: buildCommandHookCommand(url, headerFile), timeout: 5 }] }] };
}

/** Entradas do `--settings` (Pre, Post e PostFailure do Bash) que mandam cada comando ao espelho. */
export function commandMirrorHookEntries(url: string, headerFile: string): HookEntries {
  const entry = { matcher: 'Bash', hooks: [{ type: 'command', command: buildCommandHookCommand(url, headerFile), timeout: 5 }] };
  return { PreToolUse: [entry], PostToolUse: [entry], PostToolUseFailure: [entry] };
}

/**
 * SessionStart (abrir, retomar, `/clear`, compactar): manda só o `session_id` da conversa aberta, para
 * a aba reabrir a conversa certa com `--resume` mesmo com outras abas na mesma pasta.
 */
export function conversationHookEntries(url: string, headerFile: string): HookEntries {
  return { SessionStart: [{ hooks: [{ type: 'command', command: buildCommandHookCommand(url, headerFile), timeout: 5 }] }] };
}

/** Junta hooks por evento (cada lado pode ter vários `matcher`). */
export function mergeHookEntries(...all: ReadonlyArray<HookEntries | null>): HookEntries {
  const merged: Record<string, Array<Record<string, unknown>>> = {};
  for (const hooks of all) {
    for (const [event, entries] of Object.entries(hooks ?? {})) {
      merged[event] = [...(merged[event] ?? []), ...entries];
    }
  }
  return merged;
}
