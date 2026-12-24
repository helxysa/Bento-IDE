import { type ToolsSettingsDto } from './ToolsSettings';

const IDE_PART =
  'Você está no Bento IDE, com o MCP bento-ide. Para saber o que a pessoa está vendo ("este arquivo", ' +
  '"isto", "o que selecionei"), chame get_workspace_context: arquivo ativo, cursor, seleção e erros numa ' +
  'chamada só. Para propor edição, apply_edit: ela aprova no editor e a resposta já traz os erros do ' +
  'arquivo; se vier pending, check_edit com o edit_id, sem repetir a edição.';

const EFFICIENCY_PART =
  'Para gastar menos chamadas: as ferramentas mais usadas do bento-ide já vêm carregadas; as outras, carregue ' +
  'numa busca só as que for usar (pelo nome do servidor, se forem várias). Prefira as ferramentas que fazem várias etapas numa chamada e faça em ' +
  'paralelo o que não depende de outra chamada.';

const BROWSER_PART =
  'Para abrir e testar páginas, use só o bento-browser (a pessoa assiste na aba Navegador), nunca o ' +
  'MCP do playwright nem o Claude in Chrome. Para começar num app local, open_local_app com a porta: ' +
  'confere se o servidor está de pé e já abre a página; se não estiver, suba o servidor ou avise. Print de página ' +
  'inteira ou em resolução de dispositivo e lista de requisições estáticas são bloqueados: rolar é scroll_page. Se o ' +
  'bento-browser falhar ou mostrar página de outra aba ou worktree, chame browser_here antes de tudo; close_browser fecha o desta aba.';

const TEST_PLAN_PART =
  'Passo inicial obrigatório, antes de montar cenários de teste ou usar o bento-browser (navegar custa caro): ' +
  '(1) leia o código antes da página (rotas, componentes, data-testid) para já saber onde clicar; ' +
  '(2) separe verificar de explorar: fluxo já salvo, run_saved_flow (repete sem IA e só aponta o passo ' +
  'que falhou); verificação nova, script Playwright headless pelo terminal; explorar, bento-browser; ' +
  '(3) pergunte em vez de despejar: browser_find no lugar de browser_snapshot; ' +
  '(4) junte passos: browser_fill_form para formulários, browser_run_code_unsafe para vários de uma vez; ' +
  '(5) print só como prova para a pessoa, salvo em arquivo, nunca para você ver a tela; ' +
  '(6) defina um teto de N ações: se não chegou em N, pare e pergunte. Explorou e deu certo um fluxo ' +
  'que vai ser verificado de novo: save_flow com checks do resultado final, para repetir sem gastar tokens. ' +
  'Para conferir, browser_verify_text_visible/element_visible/value (passou ou falhou), não evaluate; corpo de ' +
  'resposta: browser_network_request com part response-body; console: browser_console_messages level error; ' +
  'esperar: browser_wait_for. Clique que falha ou não faz nada: click_smart (diz o motivo e contorna). Trocar de papel: ' +
  'use_session com check (save_session depois do primeiro login). browser_evaluate e browser_run_code_unsafe executam ' +
  'código livre: só se nada disso servir.';

const LEAN_PART = 'As ações do navegador não devolvem a página: use browser_find ou browser_snapshot quando precisar ver.';

const RECORDING_PART =
  'Para gravar um fluxo: prepare_recording (dá o size certo e avisa de janela errada), browser_start_video com esse size e cursor true, ' +
  'browser_video_show_actions, browser_video_chapter a cada etapa e browser_stop_video; depois ' +
  'finish_recording do bento-ide com o título, os passos e o size, que confere o vídeo, gera o GIF e desenha o fluxo no Quadro.';

const FLOW_PART =
  'Para pôr algo no Quadro do workspace: write_on_board só com o texto e o format do pedido (checklist, list, ' +
  'notes, note; flow só quando pedirem fluxo/fluxograma, aí "A -> B" vira seta), e o Bento monta os cartões ou as ' +
  'caixas e setas; com prints de tela, draw_flow_on_board. Para ler o Quadro, read_board (com filter ' +
  'para um assunto ou tag de lembrete), nunca o arquivo .excalidraw.';

const RESOURCES_PART =
  'Antes de subir containers (docker compose up, docker run), consulte list_environment_resources ' +
  'do bento-ide e prefira reaproveitar os que já estão up no projeto; crie novos quando necessário.';

const TABS_PART =
  'Worktree só por create_worktree do bento-ide (git worktree add pelo Bash é negado): ela já sai com links e .env do ' +
  'projeto e aparece nesta aba. Aba nova só quando a pessoa pedir uma aba: open_tab (segundo plano, com navegador e ' +
  'editor próprios); pesquisa rápida que só devolve texto continua num subagente.';

/** Texto do `--append-system-prompt` do Claude do Bento, conforme as ferramentas ligadas. */
export function buildIdeGuidance(settings: ToolsSettingsDto): string {
  const base = [IDE_PART, RESOURCES_PART, TABS_PART, FLOW_PART, EFFICIENCY_PART];
  const lean = settings.browserLean ? [LEAN_PART] : [];
  const parts = settings.browserEnabled ? [...base, BROWSER_PART, TEST_PLAN_PART, ...lean, RECORDING_PART] : base;
  return parts.join(' ');
}
