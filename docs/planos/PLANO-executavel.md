# Plano: Bento como executável com atualização pelo GitHub

## Fase 1 - Pedido

Gerar um AppImage do Bento que roda fora do monorepo e se atualiza sozinho pelas Releases do repositório público `helxysa/Bento-IDE`. Cada tag `vX.Y.Z` enviada ao GitHub gera e publica a versão pelo GitHub Actions.

Fora do escopo:
- `.deb`, Windows, Mac e assinatura de código.
- Ícone próprio (fica o padrão do Electron).
- Tela de atualização dentro do renderer: o aviso usa a notificação do sistema.
- Colocar tmux, claude ou Chromium dentro do pacote: o app só avisa quando falta algum.

Decisões já tomadas:
- O repositório é público, então o updater não precisa de token.
- A versão vem da tag: `extraMetadata.version`.

## Fase 2 - Pesquisa (fatos)

- O backend do Theia roda com o `node` do PATH. Fonte: `TheiaBackendProcessManager.ts:108-110`. Hoje ele usa `src-gen/backend/main.js` (`:99`), que depende de `node_modules`.
- `yarn build:ide` gera `app-browser/lib/` (77 MB), com o backend empacotado em `lib/backend/main.js` e os módulos nativos em `lib/backend/native` e `lib/prebuilds`.
- **Testado:** a pasta `lib/` copiada sozinha para o scratchpad e rodada com `ELECTRON_RUN_AS_NODE=1 electron lib/backend/main.js` sobe o Theia. A raiz respondeu 200 e o `bundle.js` também (17 MB).
- Os módulos nativos (`drivelist`, `keytar`, `watcher` e `pty`) só usam N-API (`nm -D`): não precisa recompilar para o Electron.
- O caminho do Theia é montado a partir do monorepo. Fonte: `bentoPaths.ts:26`.
- O MCP do Playwright também roda com `node` e acha o `cli.js` por `require.resolve`. Fonte: `IdeMcpRuntime.ts:22-24`. Dentro do pacote, esse caminho cai dentro do `app.asar`.
- O main só precisa de `diff`, `zod` e `@playwright/mcp` em tempo de execução. O `@bento/core-domain` já vai embutido (`electron.vite.config.ts:7`). React, Excalidraw e lucide vão embutidos no renderer pelo Vite.
- **Detalhe que muda o plano:** o app sai com `app.exit(0)` dentro de `before-quit` (`bootstrap/index.ts:99-102`), e isso pula o evento `quit`. É nesse evento que o electron-updater instala sozinho (`BaseUpdater.addQuitHandler` chama `app.once('quit')`). Então o Bento precisa chamar `autoUpdater.install(true, false)`, que é público e síncrono, antes do `app.exit`.
- O updater do AppImage só liga quando existe `process.env.APPIMAGE`. Em dev ele fica desligado.
- Requisitos externos: `tmux` fixo em `/usr/bin/tmux` (`TmuxCliSessionAdapter.ts:55`). O `claude` é achado por `ClaudeBinaryResolver`. O Chromium é achado por `findChromiumBinary`, que já dá uma mensagem clara.
- Nesta máquina: `libfuse2t64` instalada e nenhuma restrição de userns do AppArmor. O AppImage roda.
- Não existe `.github/`. Você tem mudanças pendentes no `MainContainer.ts`, então ele não será tocado.

## Fase 3 - Causa

Não é bug: n/a.

## Fase 4 - Regras que se aplicam

- C1 (R5, R31): adaptador em `infrastructure/`, montagem no bootstrap.
- C2 (R8, R27): até 250 linhas por arquivo, 60 por função e no máximo 4 parâmetros. O construtor do `TheiaBackendProcessManager` já tem 4.
- C3 (R34, FF-23): `*Adapter` precisa de teste.
- C4 (R14): nada escuta fora de `127.0.0.1`. O Theia já usa `--hostname=127.0.0.1`.
- C5 (R16): sem token no código. O workflow usa `secrets.GITHUB_TOKEN`.
- C6 (R22): textos em português.
- C7 (R23): não abrir janela. O AppImage só é aberto com o seu ok.
- C8 (R26): não mexer em arquivo com mudança sua (`MainContainer.ts`).
- C9 (R4): importar outra feature só pelo `index.ts`.
- Regra nova (R39, FF-28): processo Node filho usa `resolveNodeRuntime()`, nunca o texto `'node'` fixo.

## Fase 5 - Estratégia

1. **Escolhida: electron-builder (AppImage) + electron-updater + GitHub Releases.** Ele gera o `latest-linux.yml`, e o updater do AppImage é o mais testado no Linux.
2. Electron Forge + `update-electron-app`: descartado. O serviço update.electronjs.org não atende AppImage no Linux.
3. Updater feito à mão (consultar a API do GitHub e baixar): descartado. Repetiria checksum, troca atômica e diferencial que a biblioteca já resolve.

Riscos:
- (a) O Claude que continua vivo depois de o Bento fechar guarda um caminho de MCP que aponta para a montagem antiga do AppImage (`/tmp/.mount_*`). Ao reabrir a aba, a config é regravada; ao voltar do hibernado com `--continue`, também.
- (b) Os terminais do Theia podem herdar `ELECTRON_RUN_AS_NODE=1`. Isso será conferido no teste com janela.
- (c) O electron-builder com workspaces do yarn pode levar pacotes demais. Será conferido no tamanho do AppImage.

Reversão: apagar `electron-builder.yml`, o workflow e `features/app-release`. Fora do pacote, `resolveNodeRuntime` cai no `node` e o Theia continua em `src-gen`, ou seja, o dev se comporta como hoje.

## Fase 6 - Tarefas

### T1 - Runtime Node único (`main/shared/nodeRuntime.ts`)
Regras: C1, C2, R39
- [x] T1.1 Criar `nodeRuntime.ts` com `isPackagedApp()`, `resolveNodeRuntime()` e `toUnpackedPath()`.
- [x] T1.2 Criar `nodeRuntime.spec.ts` com os casos dev, pacote, override e caminho unpacked.

```ts
export interface NodeRuntime {
  readonly command: string;
  readonly env: Readonly<Record<string, string>>;
}
type ProcessLike = Pick<NodeJS.Process, 'env' | 'versions' | 'execPath'> & { readonly defaultApp?: boolean };
export function isPackagedApp(proc: ProcessLike = process): boolean {
  return Boolean(proc.versions.electron) && !proc.defaultApp;
}
export function resolveNodeRuntime(proc: ProcessLike = process): NodeRuntime {
  const override = proc.env['BENTO_NODE_BINARY']?.trim();
  if (override) return { command: override, env: {} };
  if (isPackagedApp(proc)) return { command: proc.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } };
  return { command: 'node', env: {} };
}
export function toUnpackedPath(file: string): string {
  return file.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
}
```
Critério: `yarn test:unit -- nodeRuntime` verde.

### T2 - Theia e MCP usam o runtime e os caminhos do pacote
Regras: C1, C2, C8
- [x] T2.1 `bentoPaths.ts`: `resolveTheiaAppDir()` devolve `path.join(process.resourcesPath, 'theia')` quando `isPackagedApp()`.
- [x] T2.2 `TheiaBackendProcessManager.ts`: a entrada é o primeiro arquivo que existir entre `src-gen/backend/main.js` e `lib/backend/main.js`. O comando e o env vêm de `resolveNodeRuntime()`, o que remove o `BENTO_NODE_BINARY` local. O construtor fica com os mesmos 4 parâmetros.
- [x] T2.3 `IdeMcpRuntime.ts`: `browserMcpServer(cdpEndpoint, node = resolveNodeRuntime())` passa a usar `node.command` e `toUnpackedPath(cli)`, e só inclui `env` quando ele não estiver vazio. Em dev, o JSON continua igual.
- [x] T2.4 Testes: atualizar e criar specs (o MCP no pacote com `env`, e em dev sem `env`).
Critério: `yarn typecheck && yarn test:unit` verde, e em dev o `mcp-config` sai byte a byte igual.

### T3 - Atualização e aviso de dependências (`features/app-release`)
Regras: C1, C3, C6, C9
- [x] T3.1 `GithubReleaseUpdateAdapter.ts` recebe por injeção o updater (a interface mínima do `autoUpdater`), `notify` e `logError`.
  - `start()`: se o updater estiver ativo, `checkForUpdates()` agora e a cada 6 h.
  - No `update-downloaded`, notifica "Bento vX baixado. Clique para reiniciar e atualizar.", e o clique chama `quitAndInstall(true, true)`.
  - `installPending()`: chama `install(true, false)` se já baixou.
  - Erros vão para o log, nunca para a tela.
- [x] T3.2 `ExternalToolsCheckAdapter.ts`: `findMissing()` confere `/usr/bin/tmux`, `claude` (resolver) e Chromium (locator), todos injetados, e devolve a lista de faltantes com como instalar.
- [x] T3.3 Os dois specs, com fakes.
- [x] T3.4 `index.ts` da feature e `bootstrap/buildAppRelease.ts`, que liga `electron-updater`, `Notification` e `dialog.showMessageBox` (aviso, não bloqueia).
- [x] T3.5 `bootstrap/index.ts`: no `whenReady`, chamar `appRelease.start()`. No `before-quit` e no `window-all-closed`, chamar `appRelease.installPending()` antes do `app.exit`.
Critério: specs verdes, e em dev nada muda (o updater fica inativo sem `APPIMAGE`).

### T4 - Empacotamento
Regras: C5
- [x] T4.1 `desktop-shell/package.json`:
  - Adicionar `description` e `"dist": "electron-vite build && electron-builder --linux AppImage"`.
  - Mover para `devDependencies` o que só o renderer usa: react, react-dom, lucide, excalidraw e `@bento/core-domain`.
  - Adicionar `electron-updater` (dep) e `electron-builder` (devDep).
- [x] T4.2 `desktop-shell/electron-builder.yml`:
  - `appId: dev.bento.ide`, `productName: Bento IDE`, `files: out/**`.
  - `asarUnpack` de `@playwright/mcp`, `playwright` e `playwright-core`.
  - `extraResources`: `../ide-workbench/app-browser/lib` vai para `theia/lib`.
  - `linux.target: AppImage`, `category: Development`, `artifactName: Bento-IDE.AppImage` (mudado na revisão: sem versão no nome, o updater troca o arquivo no lugar).
  - `publish: github helxysa/Bento-IDE`.
- [x] T4.3 `package.json` da raiz: `"dist": "yarn build:ide && yarn build && yarn workspace @bento/desktop-shell dist"`.
Critério: `yarn dist` gera `packages/desktop-shell/dist/Bento-IDE-0.1.0.AppImage`, e `app.asar` com `resources/theia/lib/backend/main.js` aparecem no `--appimage-extract`.

### T5 - Workflow de release
- [x] T5.1 `.github/workflows/release.yml`:
  - Dispara em `push` de tags `v*`, em `ubuntu-22.04` (glibc mais antiga, roda em mais distros), com `permissions: contents: write`.
  - Passos: node 22, `yarn install --frozen-lockfile`, `yarn build:ide`, `yarn build`.
  - Por último: `yarn workspace @bento/desktop-shell electron-vite build` e `electron-builder --linux AppImage --publish always -c.extraMetadata.version=${GITHUB_REF_NAME#v}`, com `GH_TOKEN=${{ secrets.GITHUB_TOKEN }}`.
Critério: o YAML é válido (`yaml` parse). A execução real só acontece quando você criar a tag.

### T6 - Regra nova e docs
- [x] T6.1 Criar `tests/fitness/node-runtime.fitness.spec.ts` (FF-28): nenhum `.ts` do main fora de `shared/nodeRuntime.ts` contém `'node'` como comando (`spawn('node'`, `command: 'node'`, `|| 'node'`).
- [x] T6.2 `docs/constitution.md`: adicionar R39 → FF-28.
- [x] T6.3 `docs/distribuicao.md`: como gerar localmente, como lançar uma versão (tag) e os requisitos da máquina.

## Rastreio
- Executável que roda fora do monorepo → T1, T2, T4
- Atualização pelo GitHub → T3, T4.2 (publish), T5
- Aviso de dependências → T3.2
- Regra nova vira teste → T6

## Fase 8 - Validação

Mudanças em relação ao plano:
- Electron fixado em `35.7.5`, porque o electron-builder exige versão exata (FF-29).
- `.github/workflows/release.yml` configura uma identidade git, porque os testes fazem commit em repositórios temporários.
- Risco (b) descartado: o próprio Theia apaga `ELECTRON_RUN_AS_NODE` ao subir e só devolve a variável aos filhos dele, então os terminais não herdam.

Passada 1, mecânica (rodada duas vezes, a segunda depois da correção):
- `yarn check:all` verde: 381 testes unitários e 42 de fitness.
- `yarn dist` gera o `Bento-IDE.AppImage` (153 MB).
- Nenhum Chromium nem Theia de teste ficou rodando.

Passada 2, requisitos (sem abrir janela):
- O `bento-ide` empacotado, rodando como Node, sobe `resources/theia/lib/backend/main.js` e responde 200, sem erros no log.
- O `cli.js` do MCP roda de `app.asar.unpacked`.
- O `app-update.yml` aponta para `github helxysa/Bento-IDE`, e o `latest-linux.yml` foi gerado.
- O app.asar só tem as dependências do main.
- Em dev nada muda: o spec garante `command: 'node'` sem `env`, e o Theia continua preferindo `src-gen`.

Passada 3, revisão:
- O diff foi relido e o `MainContainer.ts` ficou intocado.
- Achado e corrigido: o nome com versão quebraria atalhos depois de atualizar.
- `installPending` é idempotente (o fechar da janela e o `before-quit` chamam os dois).

Não verificado:
- Abrir o AppImage com janela (falta o seu ok, R23).
- Atualização de ponta a ponta: precisa de duas Releases publicadas.
