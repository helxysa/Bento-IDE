import fs from 'node:fs';
import path from 'node:path';
import { IDE_MCP_TOOLS } from '../../packages/desktop-shell/src/main/features/ide-mcp/application/IdeMcpTools';
import { REPO_ROOT } from './fitness-helpers';

/** Pedaço do JSON Schema que as ferramentas do bento-ide mostram ao Claude. */
interface SchemaNode {
  readonly type?: string;
  readonly properties?: Readonly<Record<string, SchemaNode>>;
  readonly required?: ReadonlyArray<string>;
  readonly items?: SchemaNode;
  readonly enum?: ReadonlyArray<unknown>;
  readonly additionalProperties?: unknown;
}

export interface SkillCall {
  readonly tool: string;
  readonly args: Record<string, unknown>;
}

export const IDE_SCHEMAS = new Map(IDE_MCP_TOOLS.map((tool) => [tool.name, tool.inputSchema as SchemaNode]));

/** Ferramentas do bento-browser (o `@playwright/mcp` empacotado): nome → seção do README com os parâmetros. */
export function browserToolSections(): Map<string, string> {
  const readme = fs.readFileSync(path.join(REPO_ROOT, 'node_modules/@playwright/mcp/README.md'), 'utf8');
  const sections = readme.split(/\n(?=- \*\*browser_)/);
  return new Map(sections.flatMap((section) => {
    const name = /^- \*\*(browser_[a-z_]+)\*\*/.exec(section)?.[1];
    return name ? [[name, section.split('<!--')[0] ?? section] as const] : [];
  }));
}

/** Linhas `ferramenta {json}` dos blocos ```json das seções "Chamadas prontas". */
export function readyCalls(skill: string): SkillCall[] {
  const sections = skill.split(/\n(?=## )/).filter((section) => section.startsWith('## Chamadas prontas'));
  const blocks = sections.flatMap((section) => [...section.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1] ?? ''));
  return blocks.flatMap((block) =>
    block
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        const match = /^([a-z_]+) (\{.*\})$/.exec(line);
        if (!match) {
          throw new Error(`Linha fora do formato "ferramenta {json}": ${line}`);
        }
        return { tool: match[1] ?? '', args: JSON.parse(match[2] ?? '{}') as Record<string, unknown> };
      })
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function objectProblems(value: Record<string, unknown>, schema: SchemaNode, where: string): string[] {
  const properties = schema.properties ?? {};
  const missing = (schema.required ?? []).filter((key) => !(key in value)).map((key) => `${where}: falta ${key}`);
  const extra = Object.keys(value).filter((key) => !(key in properties)).map((key) => `${where}: ${key} não existe`);
  const nested = Object.entries(value).flatMap(([key, child]) => (properties[key] ? schemaProblems(child, properties[key], `${where}.${key}`) : []));
  return [...missing, ...extra, ...nested];
}

/** Parâmetros que o esquema não conhece, obrigatórios que faltam e valores fora do enum. */
export function schemaProblems(value: unknown, schema: SchemaNode, where: string): string[] {
  if (schema.enum && !schema.enum.includes(value)) {
    return [`${where}: ${JSON.stringify(value)} fora de ${JSON.stringify(schema.enum)}`];
  }
  if (Array.isArray(value)) {
    return schema.items ? value.flatMap((item, index) => schemaProblems(item, schema.items as SchemaNode, `${where}[${index}]`)) : [];
  }
  if (isObject(value) && schema.properties && schema.additionalProperties === undefined) {
    return objectProblems(value, schema, where);
  }
  return [];
}

/** Nomes de parâmetro e valores de enum do bento-ide: o que uma skill pode citar entre crases além das ferramentas. */
export function ideVocabulary(): Set<string> {
  const words = new Set<string>();
  const visit = (schema: SchemaNode): void => {
    (schema.enum ?? []).forEach((value) => typeof value === 'string' && words.add(value));
    Object.entries(schema.properties ?? {}).forEach(([key, child]) => {
      words.add(key);
      visit(child);
    });
    if (schema.items) {
      visit(schema.items);
    }
  };
  IDE_SCHEMAS.forEach(visit);
  return words;
}
