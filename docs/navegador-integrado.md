# Navegador integrado (Playwright ao vivo dentro da IDE)

O Claude CLI de cada aba testa páginas num Chromium do próprio Bento, **sem janela no sistema** (nada rouba o foco), e você assiste ao vivo na aba **Navegador** do editor: o ícone de globo na barra da aba abre o navegador como uma aba ao lado dos arquivos, que fecha no X como qualquer arquivo.

## Como funciona
1. Ao abrir o Claude CLI de uma aba, o Bento sobe um Chromium `--headless=new` só daquela aba, com perfil próprio (cookies e armazenamento isolados por aba).
2. O `--mcp-config` da aba ganha o servidor **`bento-browser`**: o MCP oficial do Playwright (`npx @playwright/mcp@latest --cdp-endpoint ...`) apontado para esse Chromium. Todas as ferramentas do Playwright funcionam como antes.
3. A aba Navegador (widget do Theia, `BentoBrowserWidget`) recebe a página por screencast (CDP `Page.startScreencast`, JPEG). Ela só assiste; quem age na página é o Playwright. A transmissão só roda com a aba à vista e só manda quadro quando a página muda.
4. Responsiva: a janela do Chromium headless é redimensionada para o tamanho da área da aba (`Browser.setWindowBounds`), então a página é desenhada no tamanho da tela e acompanha quando você redimensiona ou divide o editor. Se o Playwright fixar um viewport, só a imagem se ajusta.
5. Ponte: a view do Theia de cada aba tem o preload `preload/ideView.ts`, que expõe `window.bentoBrowser`. O main descobre a aba pelo remetente do IPC: uma view só controla o próprio navegador.
6. Botões da aba: **iniciar** / **parar** o navegador da aba. Fechar a aba ou o app encerra o navegador e apaga o perfil.

## Detalhes
- Porta de depuração: `39300 + portOffset` da aba, só em `127.0.0.1`. Fixa por aba: parar e iniciar volta na mesma porta e o MCP reconecta sozinho.
- Chromium: o que o Playwright já baixou em `~/.cache/ms-playwright/chromium-*` (o mais novo). `BENTO_BROWSER_PATH` sobrescreve; `PLAYWRIGHT_BROWSERS_PATH` também é respeitado.
- Perfis: pasta `browser` da config do Bento (`BENTO_BROWSER_DIR` sobrescreve), 0700, apagada ao parar.
- Código: `core-domain/features/browser-preview` (regras), `main/features/browser-preview` (processo, CDP, screencast, registro, IPC), `renderer/features/browser-preview` (botão do globo), `bento-theia-extension/src/browser/BentoBrowserWidget.ts` e `BentoBrowserContribution.ts` (aba do editor), `main/bootstrap/buildBrowserPreview.ts`.

## Ligar e desligar (Configurações > Ferramentas)
- **bento-browser** ligado: o Chromium da aba sobe com o Claude, o `--mcp-config` ganha o `bento-browser` e o globo aparece. Desligado: os navegadores abertos são fechados na hora, o globo some, o ▶ da aba Navegador recusa ("desligado em Configurações > Ferramentas") e o próximo Claude da aba abre sem o servidor.
- **Bloquear navegadores concorrentes** (padrão ligado): o Claude do Bento abre com `--disallowedTools mcp__playwright mcp__claude-in-chrome --no-chrome`. `mcp__<servidor>` casa todas as ferramentas do servidor (doc oficial de permissões do Claude Code); `--no-chrome` desliga o Claude in Chrome só naquela sessão. Fora do Bento nada muda.
- As escolhas ficam em `<config do Bento>/tools-settings.json` (0600; `BENTO_TOOLS_SETTINGS_PATH` sobrescreve), lidas a cada abertura do Claude. Valem para o próximo Claude de cada aba: use ↺ ao lado do CLI.

## Bolinha no globo
- Quando o Claude abre ou navega uma página e a aba Navegador não está transmitindo, o globo ganha uma bolinha. Abrir o Navegador (globo ou a própria aba) apaga. O painel não abre sozinho.
- Vem de um observador CDP leve por navegador (`BrowserActivityObserver`: só `Target.setDiscoverTargets`, sem screencast nem anexar em página), que manda `bento:browser:activity` para a janela principal.

## Limites
- A aba é uma sequência de imagens (aprox. 5 a 15 quadros por segundo): bom para acompanhar, animações ficam picotadas.
- Você ainda não interage dentro da aba (clicar/digitar). É a próxima etapa.
- Claude rodando fora do Bento continua com o `playwright` do `~/.claude.json` (com janela).
- Sessões do Claude abertas antes desta versão não têm o `bento-browser`: use o botão ↺ (reiniciar Claude CLI) ao lado do CLI, ou dê `/exit` e abra o CLI de novo (o Bento reabre o Claude quando a sessão ficou só no shell). A conversa antiga continua acessível com `/resume`.
- Com o bloqueio desligado, o Claude pode ainda escolher o `playwright` ou o Claude in Chrome; a orientação do `--append-system-prompt` pede para usar o `bento-browser`.
- Se o Bento for morto à força, o Chromium pode ficar vivo e a porta ocupada; a aba mostra "A porta N já está em uso". Feche o processo órfão (`pkill -f 'remote-debugging-port=39'`).
- Sem Chromium no cache: o Claude abre normalmente, sem o `bento-browser`; a aba mostra como instalar (`npx playwright install chromium`).

## Testes (sem janela)
- `BrowserPreview.integration.spec.ts`: Chromium real, transmissão de página aberta por outro cliente, porta ocupada, fechamento do app, viewport acompanhando o tamanho da aba.
- `BrowserMcpFlow.integration.spec.ts`: caminho completo (config da aba → MCP do Playwright → clique → quadros na aba Navegador). Fica fora do `check:all`; rode com `BENTO_MCP_FLOW=1 npx vitest run packages/desktop-shell/src/main/features/browser-preview`.
