/** Seção que o MCP do Playwright põe em cada resposta de ação, com o código equivalente do passo. */
const CODE_SECTION = /### Ran Playwright code\n```[a-z]*\n([\s\S]*?)\n```/g;
const MAX_TEXT = 2_000_000;

/** Todo texto dentro da resposta do hook (o formato do `tool_response` de MCP varia: string, lista ou objeto). */
export function textOf(value: unknown, out: string[] = [], budget = { left: MAX_TEXT }): string[] {
  if (budget.left <= 0) {
    return out;
  }
  if (typeof value === 'string') {
    out.push(value);
    budget.left -= value.length;
  } else if (Array.isArray(value)) {
    value.forEach((item) => textOf(item, out, budget));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => textOf(item, out, budget));
  }
  return out;
}

/** Código Playwright dos passos que a resposta traz (vazio quando a ferramenta só leu a página). */
export function extractPlaywrightCode(response: unknown): string[] {
  return textOf(response).flatMap((text) => [...text.matchAll(CODE_SECTION)].map((match) => (match[1] ?? '').trim()).filter(Boolean));
}
