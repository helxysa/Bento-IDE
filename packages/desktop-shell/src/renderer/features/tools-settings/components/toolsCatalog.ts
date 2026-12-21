/** O que cada servidor MCP do Bento entrega ao Claude (texto da tela "Ferramentas"). */
export const IDE_DESCRIPTION =
  'Liga o Claude ao editor: ele vê o arquivo aberto, a seleção e os erros, abre arquivos na linha certa ' +
  'e propõe edições que você aprova no próprio editor.';

export const BROWSER_DESCRIPTION =
  'Chromium da aba, sem janela, que você assiste ao vivo na aba Navegador (globo). O Claude usa o ' +
  'Playwright nele para abrir páginas, clicar, preencher e tirar print. Desligado, o Chromium não sobe, ' +
  'o servidor não entra no Claude e o globo some.';

export const BLOCK_DESCRIPTION =
  'Tira do Claude do Bento o servidor playwright e o Claude in Chrome, para ele não abrir páginas fora ' +
  'do navegador da aba. Só vale para o Claude aberto pelo Bento; no seu terminal nada muda.';

export const MIRROR_DESCRIPTION =
  'Cada comando que o Claude roda (npm install, uv, pip, migrations...) abre uma aba de terminal no Code, na pasta onde ele roda, com a saída ao vivo. O comando não muda: o Bento só lê a saída que o próprio Claude grava. Vale na hora para o Claude aberto depois desta versão (↺ no anterior).';

export const READ_ONLY_DESCRIPTION =
  'Também abre terminal para comandos que só leem, como ls, cat, grep e git status. Desligado, eles não poluem o painel.';

export const LEAN_DESCRIPTION =
  'Gasta menos tokens por passo: clicar e digitar não devolvem a página inteira ao Claude (ele pede quando ' +
  'precisa ver) e os prints vão só para arquivo. Em teste: o Bento mede o tamanho de cada resposta do ' +
  'navegador para comparar com o modo normal.';
