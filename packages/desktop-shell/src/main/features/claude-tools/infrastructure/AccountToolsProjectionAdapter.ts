import fs from 'node:fs/promises';
import path from 'node:path';
import { type AccountToolsProjection, type ClaudeSkillTool, type ClaudeToolsInventory } from '@bento/core-domain';
import { writeJsonAtomically } from '../../../shared/jsonFile';
import { MANIFEST_FILE, MARKETPLACES_FILE, objectOf, type ProjectionManifest, readJsonObject, readManifest, REGISTRY_FILE } from './claudeConfigFiles';

async function isInside(root: string, candidate: string): Promise<boolean> {
  const [base, target] = await Promise.all([fs.realpath(root).catch(() => path.resolve(root)), fs.realpath(candidate).catch(() => path.resolve(candidate))]);
  return target === base || target.startsWith(`${base}${path.sep}`);
}

/**
 * Leva plugins e skills para a pasta de uma conta do Bento. Só acrescenta ou tira o que ele mesmo
 * pôs (anotado em `.bento-tools.json`); o que a pessoa instalou na conta fica como está. Nunca
 * escreve fora de `accountsRoot`.
 */
export class AccountToolsProjectionAdapter implements AccountToolsProjection {
  private queue: Promise<unknown> = Promise.resolve();

  public constructor(private readonly accountsRoot: string) {}

  public apply(configDir: string, inventory: ClaudeToolsInventory): Promise<ReadonlyArray<string>> {
    // Duas abas da mesma conta abrindo juntas: uma escrita por vez.
    const run = this.queue.then(() => this.write(configDir, inventory));
    this.queue = run.catch(() => undefined);
    return run.catch((error: unknown) => [`Não foi possível aplicar na conta: ${error instanceof Error ? error.message : 'erro ao gravar'}.`]);
  }

  private async write(configDir: string, inventory: ClaudeToolsInventory): Promise<string[]> {
    if (!(await isInside(this.accountsRoot, configDir))) {
      return ['A pasta da conta não é do Bento: nada foi escrito nela.'];
    }
    const warnings: string[] = [];
    const manifest = await readManifest(configDir);
    const plugins = await this.writeRegistry(configDir, inventory, manifest, warnings);
    await this.writeMarketplaces(configDir, inventory, warnings);
    const skills = await this.linkSkills(configDir, inventory.skills, manifest, warnings);
    await writeJsonAtomically(path.join(configDir, MANIFEST_FILE), { plugins, skills });
    return warnings;
  }

  private async writeRegistry(configDir: string, inventory: ClaudeToolsInventory, manifest: ProjectionManifest, warnings: string[]): Promise<string[]> {
    const file = path.join(configDir, REGISTRY_FILE);
    const current = await readJsonObject(file, warnings);
    if (current === null) {
      return [...manifest.plugins];
    }
    const before = objectOf(current['plugins']);
    const ours = new Set(manifest.plugins);
    const kept = Object.fromEntries(Object.entries(before).filter(([id]) => !ours.has(id)));
    const added = inventory.plugins.filter((plugin) => !(plugin.id in kept));
    const after = { ...kept, ...Object.fromEntries(added.map((plugin) => [plugin.id, [{ ...plugin.entry, scope: 'user', projectPath: undefined }]])) };
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      await writeJsonAtomically(file, { version: 2, ...current, plugins: after });
    }
    return added.map((plugin) => plugin.id);
  }

  /** Só o que falta: o catálogo que a conta já baixou é o dela. */
  private async writeMarketplaces(configDir: string, inventory: ClaudeToolsInventory, warnings: string[]): Promise<void> {
    const file = path.join(configDir, MARKETPLACES_FILE);
    const current = await readJsonObject(file, warnings);
    if (current !== null && Object.keys(inventory.marketplaces).some((name) => !(name in current))) {
      await writeJsonAtomically(file, { ...inventory.marketplaces, ...current });
    }
  }

  private async linkSkills(configDir: string, skills: ReadonlyArray<ClaudeSkillTool>, manifest: ProjectionManifest, warnings: string[]): Promise<string[]> {
    const base = path.join(configDir, 'skills');
    await fs.mkdir(base, { recursive: true, mode: 0o700 });
    const wanted = new Map(skills.map((skill) => [skill.name, skill.directory]));
    for (const name of manifest.skills.filter((skill) => !wanted.has(skill))) {
      await this.unlinkOwned(path.join(base, name));
    }
    const linked: string[] = [];
    for (const [name, directory] of wanted) {
      const link = path.join(base, name);
      if (manifest.skills.includes(name)) {
        await this.unlinkOwned(link);
      }
      // A skill é desta conta, ou a pessoa já tem uma com o nome: fica como está.
      if (await fs.lstat(link).then(() => true, () => false)) {
        continue;
      }
      // Junction não exige administrador no Windows; fora dele o Node ignora o tipo.
      await fs.symlink(directory, link, 'junction').then(
        () => linked.push(name),
        () => warnings.push(`Não foi possível ligar a skill "${name}".`)
      );
    }
    return linked;
  }

  private async unlinkOwned(link: string): Promise<void> {
    if ((await fs.lstat(link).catch(() => null))?.isSymbolicLink()) {
      await fs.unlink(link);
    }
  }
}
