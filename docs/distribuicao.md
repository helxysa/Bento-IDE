# Distribuição: AppImage com atualização pelo GitHub

O Bento é distribuído como um AppImage. Cada versão é uma Release do repositório público `helxysa/Bento-IDE`, e o Bento instalado se atualiza sozinho.

## Lançar uma versão

1. Com tudo commitado na `main`, crie a tag: `git tag v0.2.0 && git push origin v0.2.0`.
2. O workflow `.github/workflows/release.yml` roda `yarn check:all`, gera o AppImage e publica a Release `v0.2.0` com o `Bento-IDE.AppImage` e o `latest-linux.yml`. O nome do arquivo não tem versão: o updater troca o arquivo no lugar, e atalhos para ele continuam valendo.
3. A versão do app vem da tag. O `version` do `package.json` não precisa mudar.

A tag precisa ser maior que a anterior (semver). O updater ignora versão igual ou menor.

## Como o Bento se atualiza

1. Ao abrir, e depois a cada 6 h, o Bento lê o `latest-linux.yml` da última Release (`features/app-release`).
2. Se tiver versão nova, ele baixa em segundo plano e mostra uma notificação do sistema.
3. Clicar na notificação reinicia o Bento já na versão nova. Se você só fechar o Bento, a troca acontece ao fechar, e a próxima abertura já é a nova.

Só o AppImage se atualiza. Em dev (`yarn dev:desktop`) o updater fica desligado, porque não existe `APPIMAGE`.

O Bento sai com `app.exit`, que pula o evento `quit` em que o electron-updater instalaria sozinho. Por isso o `before-quit` chama `appRelease.installPending()`.

## Gerar localmente

`yarn dist`. Ele faz o build do Theia, o build do app e gera `packages/desktop-shell/dist/Bento-IDE.AppImage`, sem publicar nada.

## O que vai dentro do AppImage

- O app Electron (`out/`), com as dependências do main: `zod`, `diff`, `electron-updater` e o MCP do Playwright (fora do asar, porque roda em outro processo).
- As extensões VS Code do editor (`app-browser/plugins`: Volar, TypeScript, Prettier e gramáticas) em `resources/theia/plugins`. O `yarn build:ide` as baixa do Open VSX nas versões fixas de `app-browser/package.json` (`theiaPlugins`), e o backend do Theia as carrega com `--plugins=local-dir:`. Elas rodam num processo de extensões por aba, também com o Node do Electron.
- O Theia já empacotado (`app-browser/lib`) em `resources/theia/lib`. Ele roda com o próprio Electron como Node (`ELECTRON_RUN_AS_NODE`, ver `shared/nodeRuntime.ts`). Os módulos nativos dele usam N-API, então não precisam ser recompilados.

## O que a máquina precisa ter

O Bento avisa na abertura quando falta algum destes:

- `tmux` em `/usr/bin/tmux`: `sudo apt install tmux`
- Claude Code (`claude`): `curl -fsSL https://claude.ai/install.sh | bash`
- Chromium do Playwright, para o navegador integrado: `npx playwright install chromium`
- `libfuse2` (Ubuntu 24.04 / Pop!_OS 24.04: `libfuse2t64`), para rodar o AppImage

## Instalar

1. Baixe o `Bento-IDE.AppImage` da última Release para `~/Applications/`.
2. Rode `chmod +x ~/Applications/Bento-IDE.AppImage`.
3. Abra uma vez.

Na abertura, o Bento grava `~/.local/share/applications/bento-ide.desktop` e o ícone, e a partir daí aparece na busca de apps (`features/app-release/infrastructure/DesktopEntryAdapter.ts`). Se você mover o arquivo, a próxima abertura corrige o caminho. As atualizações mantêm o nome do arquivo, então o atalho continua valendo.

Não use o AppImage de `packages/desktop-shell/dist/`: o `yarn dist` apaga essa pasta a cada build.
