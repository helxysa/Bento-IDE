/** O que cada servidor MCP do Bento entrega ao Claude (texto da tela "Ferramentas"). */
export const IDE_TOOLS = [
  'get_active_editor',
  'get_editor_selection',
  'get_active_file_content',
  'get_open_files',
  'get_cursor_position',
  'get_workspace_context',
  'get_diagnostics',
  'open_file',
  'open_file_at_line',
  'reveal_file',
  'show_diff',
  'apply_edit',
  'check_edit',
  'execute_ide_command',
  'list_environment_resources',
  'open_local_app',
  'finish_recording',
  'convert_video_to_gif',
  'draw_flow_on_board',
  'write_on_board'
] as const;

export const BROWSER_TOOLS = [
  'browser_navigate',
  'browser_snapshot',
  'browser_click',
  'browser_type',
  'browser_fill_form',
  'browser_take_screenshot',
  'browser_console_messages',
  'browser_network_requests',
  'browser_evaluate',
  'browser_tabs'
] as const;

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
