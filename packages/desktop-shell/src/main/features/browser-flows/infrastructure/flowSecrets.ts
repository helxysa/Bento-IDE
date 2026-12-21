import { promises as fs } from 'node:fs';
import path from 'node:path';

/** Segredos locais da aba (senhas de QA): `<aba>/.bento/segredos.env`, 0600, fora do git. */
export const SECRETS_RELATIVE_FILE = path.join('.bento', 'segredos.env');
const KEY = /^[A-Z][A-Z0-9_]*$/;
const MAX_BYTES = 64 * 1024;
/** Valor curto demais aparece por acaso em qualquer texto: não é procurado nem apagado das mensagens. */
export const MIN_SECRET_CHARS = 3;

export type Secrets = Readonly<Record<string, string>>;

function unquote(value: string): string {
  const quoted = /^(['"])([\s\S]*)\1$/.exec(value);
  return quoted ? (quoted[2] ?? '') : value;
}

/** `CHAVE=valor` por linha; ignora vazias, `#` e chave fora do padrão; aceita `export ` e aspas em volta. */
export function parseDotenv(text: string): Record<string, string> {
  const secrets: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, '');
    const at = line.indexOf('=');
    const key = line.slice(0, at).trim();
    if (line.startsWith('#') || at <= 0 || !KEY.test(key)) {
      continue;
    }
    const value = unquote(line.slice(at + 1).trim());
    if (value !== '') {
      secrets[key] = value;
    }
  }
  return secrets;
}

/** Lê os segredos da aba (arquivo ausente: nenhum); deixa o arquivo só legível pela pessoa. */
export async function readSecrets(workspaceDirectory: string): Promise<Secrets> {
  const file = path.join(workspaceDirectory, SECRETS_RELATIVE_FILE);
  const stat = await fs.stat(file).catch(() => null);
  if (!stat?.isFile() || stat.size > MAX_BYTES) {
    return {};
  }
  if ((stat.mode & 0o077) !== 0) {
    await fs.chmod(file, 0o600).catch(() => undefined);
  }
  return parseDotenv(await fs.readFile(file, 'utf8'));
}

/** Troca cada valor de segredo no texto por `<segredo:CHAVE>` (mensagem que volta para a IA). */
export function scrubSecrets(text: string, secrets: Secrets): string {
  const entries = Object.entries(secrets)
    .filter(([, value]) => value.length >= MIN_SECRET_CHARS)
    .sort(([, a], [, b]) => b.length - a.length);
  return entries.reduce((out, [key, value]) => out.split(value).join(`<segredo:${key}>`), text);
}
