import URI from '@theia/core/lib/common/uri';
import {
  type LabelProviderContribution,
  URIIconReference
} from '@theia/core/lib/browser/label-provider';
import { injectable } from '@theia/core/shared/inversify';

const EXACT_NAME_ICONS: Readonly<Record<string, string>> = {
  'package.json': 'bento-icon-npm',
  'yarn.lock': 'bento-icon-lock',
  'package-lock.json': 'bento-icon-lock',
  'pnpm-lock.yaml': 'bento-icon-lock',
  '.gitignore': 'bento-icon-git',
  'tsconfig.json': 'bento-icon-tsconfig',
  'tsconfig.base.json': 'bento-icon-tsconfig',
  'eslint.config.mjs': 'bento-icon-eslint',
  'vitest.config.ts': 'bento-icon-test',
  'playwright.config.ts': 'bento-icon-test',
  'agents.md': 'bento-icon-md'
};

const EXT_ICONS: Readonly<Record<string, string>> = {
  ts: 'bento-icon-ts',
  tsx: 'bento-icon-tsx',
  js: 'bento-icon-js',
  mjs: 'bento-icon-js',
  cjs: 'bento-icon-js',
  jsx: 'bento-icon-tsx',
  json: 'bento-icon-json',
  md: 'bento-icon-md',
  css: 'bento-icon-css',
  scss: 'bento-icon-css',
  html: 'bento-icon-html',
  yml: 'bento-icon-yaml',
  yaml: 'bento-icon-yaml',
  lock: 'bento-icon-lock',
  sh: 'bento-icon-shell',
  bash: 'bento-icon-shell',
  py: 'bento-icon-py'
};

function extractUri(element: object): { readonly uri: URI | undefined; readonly isFolder: boolean } {
  if (element instanceof URI) {
    return { uri: element, isFolder: false };
  }
  if (URIIconReference.is(element)) {
    return { uri: element.uri, isFolder: element.id === 'folder' };
  }
  const candidate = element as {
    uri?: unknown;
    resource?: unknown;
    isDirectory?: boolean;
    fileStat?: { isDirectory?: boolean; resource?: unknown };
  };
  // FileStat (usado pela árvore do Explorer) guarda o endereço em `resource`.
  if (candidate.resource instanceof URI) {
    return { uri: candidate.resource, isFolder: Boolean(candidate.isDirectory) };
  }
  if (candidate.uri instanceof URI) {
    return {
      uri: candidate.uri,
      isFolder: Boolean(candidate.fileStat?.isDirectory ?? candidate.isDirectory)
    };
  }
  if (candidate.fileStat?.resource instanceof URI) {
    return {
      uri: candidate.fileStat.resource,
      isFolder: Boolean(candidate.fileStat.isDirectory)
    };
  }
  return { uri: undefined, isFolder: false };
}

function resolveFileIconClass(fileName: string): string {
  const lower = fileName.toLowerCase();
  const exact = EXACT_NAME_ICONS[lower];
  if (exact) {
    return exact;
  }
  if (lower.endsWith('.spec.ts') || lower.endsWith('.test.ts') || lower.endsWith('.spec.tsx')) {
    return 'bento-icon-test';
  }
  const parts = lower.split('.');
  const ext = parts.length > 1 ? (parts[parts.length - 1] ?? '') : '';
  return EXT_ICONS[ext] ?? 'bento-icon-file';
}

@injectable()
export class BentoMaterialIconContribution implements LabelProviderContribution {
  public canHandle(element: object): number {
    const { uri, isFolder } = extractUri(element);
    if (uri || isFolder) {
      return 100;
    }
    return 0;
  }

  public getIcon(element: object): string {
    const { uri, isFolder } = extractUri(element);
    if (isFolder) {
      return 'bento-mat-icon bento-icon-folder';
    }
    const name = uri?.displayName ?? '';
    return `bento-mat-icon ${resolveFileIconClass(name)}`;
  }
}
