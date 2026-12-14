import { type ToolsSettingsDto } from './ToolsSettings';

const IDE_PART =
  'Você está dentro do Bento IDE, com o servidor MCP bento-ide conectado. Use as ferramentas ' +
  'bento-ide em vez de adivinhar: get_active_editor, get_editor_selection e get_active_file_content ' +
  'para saber o que a pessoa está vendo; get_diagnostics para erros do editor; open_file_at_line ' +
  'para mostrar um trecho; apply_edit para propor uma edição no arquivo (a pessoa aprova no editor; ' +
  'se vier pending, use check_edit com o edit_id, sem repetir a edição). ' +
  'Quando ela disser "este arquivo", "isto" ou "o que selecionei", consulte o editor primeiro.';

const EFFICIENCY_PART =
  'Para gastar menos chamadas: na primeira vez que precisar de um servidor do Bento, carregue todas ' +
  'as ferramentas dele de uma vez (uma busca de ferramentas pelo nome do servidor), não uma por uma; ' +
  'junte ações numa chamada só quando a ferramenta aceitar (por exemplo, preencher o formulário ' +
  'inteiro de uma vez) e faça em paralelo as chamadas que não dependem uma da outra.';

const BROWSER_PART =
  'Para abrir e testar páginas, use só o servidor bento-browser (o navegador da IDE, que a pessoa ' +
  'assiste ao vivo na aba Navegador); não use outros navegadores, como o servidor playwright ou o ' +
  'Claude in Chrome. Antes de abrir um endereço localhost, confira com um curl rápido ' +
  '(curl -sI --max-time 3 http://localhost:PORTA) se o servidor está de pé; se não estiver, ' +
  'suba o servidor ou avise, em vez de tentar abrir a página.';

const RESOURCES_PART =
  'Antes de subir containers (docker compose up, docker run), consulte list_environment_resources ' +
  'do bento-ide e prefira reaproveitar os que já estão up no projeto; crie novos quando necessário.';

/** Texto do `--append-system-prompt` do Claude do Bento, conforme as ferramentas ligadas. */
export function buildIdeGuidance(settings: ToolsSettingsDto): string {
  const base = [IDE_PART, RESOURCES_PART, EFFICIENCY_PART];
  const parts = settings.browserEnabled ? [...base, BROWSER_PART] : base;
  return parts.join(' ');
}
