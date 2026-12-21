import { type ToolsSettingsDto } from './ToolsSettings';

const IDE_PART =
  'Você está no Bento IDE, com o MCP bento-ide. Para saber o que a pessoa está vendo ("este arquivo", ' +
  '"isto", "o que selecionei"), chame get_workspace_context: arquivo ativo, cursor, seleção e erros numa ' +
  'chamada só. Para propor edição, apply_edit: ela aprova no editor e a resposta já traz os erros do ' +
  'arquivo; se vier pending, check_edit com o edit_id, sem repetir a edição.';

const EFFICIENCY_PART =
  'Para gastar menos chamadas: carregue as ferramentas de um servidor do Bento de uma vez (uma busca ' +
  'pelo nome do servidor), prefira as ferramentas que fazem várias etapas numa chamada e faça em ' +
  'paralelo o que não depende de outra chamada.';

const BROWSER_PART =
  'Para abrir e testar páginas, use só o bento-browser (a pessoa assiste na aba Navegador), nunca o ' +
  'playwright nem o Claude in Chrome. Navegar custa caro: antes, leia no código as rotas e os textos ' +
  'dos botões; para começar num app local, open_local_app com a porta; para achar um elemento, ' +
  'browser_find em vez de browser_snapshot; print só como prova para a pessoa. Fluxo que deu certo e ' +
  'vai ser verificado de novo: save_flow; depois, run_saved_flow repete sem IA e só aponta o passo que falhou.';

const LEAN_PART = 'As ações do navegador não devolvem a página: use browser_find ou browser_snapshot quando precisar ver.';

const RECORDING_PART =
  'Para gravar um fluxo: browser_start_video (size = innerWidth x innerHeight da página, cursor true), ' +
  'browser_video_show_actions, browser_video_chapter a cada etapa e browser_stop_video; depois ' +
  'finish_recording do bento-ide com o título e os passos, que gera o GIF e desenha o fluxo no Quadro.';

const FLOW_PART =
  'Para pôr um fluxo no Quadro do workspace: write_on_board só com o texto (lista, "A -> B", "# Título"), ' +
  'e o Bento monta caixas e setas; com prints de tela, draw_flow_on_board.';

const RESOURCES_PART =
  'Antes de subir containers (docker compose up, docker run), consulte list_environment_resources ' +
  'do bento-ide e prefira reaproveitar os que já estão up no projeto; crie novos quando necessário.';

/** Texto do `--append-system-prompt` do Claude do Bento, conforme as ferramentas ligadas. */
export function buildIdeGuidance(settings: ToolsSettingsDto): string {
  const base = [IDE_PART, RESOURCES_PART, FLOW_PART, EFFICIENCY_PART];
  const browser = settings.browserLean ? [BROWSER_PART, LEAN_PART, RECORDING_PART] : [BROWSER_PART, RECORDING_PART];
  const parts = settings.browserEnabled ? [...base, ...browser] : base;
  return parts.join(' ');
}
