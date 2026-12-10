# Plano: PDF dentro da IDE (e links externos do terminal)

## Fase 1: pedido
1. Clicar num `.pdf` (explorador, abrir rápido, link do terminal) abre o PDF dentro da IDE, como aba de editor. Requisitos:
   - leve: nada pesado até abrir o primeiro PDF;
   - arquivo grande não trava;
   - recarrega se o arquivo mudar;
   - erro claro se estiver corrompido ou não existir;
   - sem afrouxar a segurança.
2. (Pedido adicional) Ctrl+click em `http://`/`https://` no terminal do Claude abre no navegador do sistema, e só esse caso. Arquivo, PDF e navegador do Bento não mudam.

## Fase 2: pesquisa (arquivo:linha)
PDF:
- Theia 1.77.1 do app (`app-browser/package.json`): sem mini-browser e sem viewer de PDF. Um `.pdf` cai no editor de texto, porque não há `OpenHandler` para ele.
- Padrão do Bento para aba própria: `WidgetOpenHandler` + `WidgetFactory`, como no preview de Markdown (`markdown/bindBentoMarkdown.ts:14-30`, prioridade 200 em `BentoMarkdownOpenHandler.ts:12`).
- Electron 35.7.5: o binário tem o visualizador de PDF do Chromium (strings "Chromium PDF Viewer", `pdf_viewer_wrapper`, `application/x-google-chrome-pdf`). `webPreferences.plugins` tem padrão `false` (`electron.d.ts:18001-18004`), e a view do Theia não ligava (`LruWebContentsViewPool.ts`).
- Arquivo local para o renderer: o backend do Theia já tem `GET /file?<uri>` (`@theia/filesystem/src/node/download/file-download-endpoint.ts:58-65`):
  - usa `sendFile`: tipo por extensão, inline, com Range;
  - é protegido pelo cookie de conexão `SameSite=Strict; HttpOnly` (`core/src/node/hosting/browser-connection-token.ts:57-66`);
  - o frontend do Theia não tem CSP.
  Testado com o backend real em 127.0.0.1, sem janela:
  - sem cookie: 403;
  - com cookie: 200 `application/pdf`, `Accept-Ranges`, `max-age=0`, arquivo igual;
  - Range: 206;
  - inexistente: 404.

Links externos:
- Hoje: `UrlLinkProvider` (`@theia/terminal/src/browser/terminal-url-link-provider.ts:35-64`) → `HttpOpenHandler` (`core/src/browser/http-open-handler.ts:44-46`) → `window.open` (`default-window-service.ts:55-56`).
- O main não tinha `setWindowOpenHandler` (grep vazio). O Electron abria uma **janela própria** com o site.

## Fase 3: causa
- PDF: não existia quem abrisse `.pdf`. Mesmo com um iframe, o visualizador do Chromium está desligado na view (`plugins: false`).
- Link: sem `setWindowOpenHandler`, o `window.open` do Theia vira janela do Electron.

## Fase 4: regras
- R35/FF-24: nada pesado estático. O PDF não usa dependência nenhuma.
- R36 nova/FF-25 novo: toda janela/view com `contextIsolation`, `sandbox` e sem `nodeIntegration`; `plugins` só na view do Theia; `webviewTag` nunca.
- R13/R18: nenhum IPC novo. R10: sem `eslint-disable`. R27: o pool não cresce; a criação da view foi extraída.
- R23: sem janela. R25: `build:ide`.

## Fase 5: estratégias
PDF:
- (a) recomendada: visualizador nativo do Chromium num `<iframe>` apontando para o `/file` da mesma origem. Zero dependência, zoom, busca e páginas prontos, streaming com Range. O custo é ligar `plugins: true` só na view do Theia; o Electron não tem outro plugin além desse.
- (b) pdf.js sob demanda: alguns MB, mais código e um worker para empacotar. Fica de reserva, se (a) não renderizar no Electron dela.
- (c) extensão de terceiros: não há uma oficial para Theia 1.77 sem trazer mini-browser/plugins VS Code. Descartada.

Links: o caminho oficial do Electron, `setWindowOpenHandler` na view do Theia, sem ponte nova:
- o provider de URL do terminal chama `window.open(url, 'bento-external-link')`;
- o main valida (http/https, sem controle/espaço, sem usuário:senha) e chama `shell.openExternal`;
- pedido com esse nome e URL inválida é negado;
- qualquer outro `window.open` segue igual (`allow`).
- `localhost:3000` sem esquema fica como era (o pedido fala em `http://`/`https://`).

## Fase 6: tarefas
1. `pdf/pdfSource.ts` (+ spec): extensão, prioridade, URL `/file?<uri codificada>`, cabeçalho `%PDF` no primeiro KB, mensagens.
2. `pdf/BentoPdfViewerWidget.ts`, `pdf/BentoPdfOpenHandler.ts` (prioridade 500), `pdf/bindBentoPdf.ts`, `style/bento-pdf.css`; ligado em `bento-frontend-module.ts`.
3. Main: `ideWebContentsView.ts` (criação da view saída do pool, com `plugins: true` e `setWindowOpenHandler`), `externalLinks.ts` (+ spec).
4. Theia: `terminalExternalLinks.ts` (+ spec), `BentoUrlLinkProvider.ts` (rebind do `UrlLinkProvider`).
5. FF-25 (`tests/fitness/electron-web-preferences.fitness.spec.ts`) e R36 na constitution.

## Fase 7: execução
- O widget confere o arquivo (existe? pasta? `%PDF` no primeiro KB, lido com `position/length`) e mostra o iframe ou o erro.
- Recarrega com debounce de 300 ms quando o arquivo muda: um iframe novo revalida no servidor.
- Várias abas ao mesmo tempo: o id do widget é a URI.

## Fase 8: validação
- Passada 1:
  - typecheck e lint 0;
  - unit 218/219: a falha é a antiga, porta 41240;
  - fitness 36/36, com a entrada provisória do `ProjectIdeShellPage` da outra sessão (a baseline voltou ao que era);
  - `yarn build` e `yarn build:ide` ok; o bundle tem o PDF e o link externo, o `out/main` tem o `setWindowOpenHandler`.
- Passada 2: backend do Theia real (sem janela), `/file` como descrito acima. Specs:
  - PDF: 6 testes;
  - links no main: https/http externo; `file:`, `javascript:`, `ssh:`, `data:`, caminho e malformada negados; outro `window.open` inalterado;
  - links no Theia: só http/https trocados; arquivo e localhost como antes.
  Processos encerrados.
- Passada 3: sem IPC novo, sem `nodeIntegration`, sem CSP afrouxada. A única mudança de segurança é `plugins: true` na view do Theia, travada pelo FF-25. O `/file` só recebe a URI aberta.

Não verificado (precisa de janela)
- Se o visualizador do Chromium renderiza dentro do iframe na view do Electron 35 com `plugins: true`. É o ponto principal: a configuração bate com o que o Electron documenta, mas não vi na tela. Se não renderizar, o plano B é o pdf.js sob demanda.
- Clique no explorador, no abrir rápido e no terminal abrindo a aba; recarregar ao mudar; o link externo chegando ao navegador do sistema.
