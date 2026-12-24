# Persistência das sessões: o que sobrevive a quê

Complemento do `PLANO-terminal-proprio.md`. "Hoje" foi lido do código (commit 6f6114b em diante); "no serviço" é proposta, ainda não implementada.

## 1. Eventos

- **E1. Fechar e abrir o Bento.**
- **E2. Atualizar o Bento.**
- **E3. Aba hibernada** (view descartada; Claude parado há 30 min).
- **E4. Reiniciar ou desligar o PC.**
- **E5. Cair o tmux** (ou o serviço), com o PC ligado.
- **E6. Fechar a aba** ou remover o projeto.

## 2. O que é guardado

### P1. Mapa aba ↔ sessões
- Hoje: `tabs.json` guarda o nome base; as sessões são `<aba>`, `<aba>_claude`, `<aba>_cmd<n>`.
- E1 a E5: fica. E6: sai.
- No serviço: mesmos nomes e mesmo `tabs.json`. Sem migração de dados.

### P2. Processos vivos
- Hoje: são filhos do tmux.
- E1, E2: continuam. E3: terminal comum continua; o Claude parado é encerrado. E4, E5: morrem. E6: a árvore inteira é encerrada.
- No serviço: igual. Fechar o app nunca encerra o serviço.
- Limite: com o app fechado, o Claude segue rodando, mas as ferramentas e os hooks do Bento não respondem.

### P3. Tela e rolagem do terminal comum
- Hoje: na memória do tmux, mais a foto em `session-snapshots/<aba>/` (a cada 15 min e ao fechar o app).
- E1, E2, E3: volta do tmux. E4, E5: volta a foto, com um shell novo. E6: apagada.
- No serviço: xterm headless em memória e instantâneo em disco.

### P4. Conversa do Claude
- Hoje: id em `claude-conversations.json`, marcas em `claude-resume.json`; o conteúdo é do próprio Claude.
- E1, E2: o processo segue. E3, E4, E5: volta com `--resume`. E6: o id é apagado.
- No serviço: sem mudança. A tela do Claude não precisa de foto.

### P5. Histórico de comandos
- Hoje: `command-history/<aba>/` (até 200 KB por comando, 20 MB por aba, segredos trocados).
- E1 a E5: fica. Quem estava "rodando" vira "desligado" (E4, E5) ou "fim" (E1). E6: apagado.
- No serviço: sem mudança. Passa a ser a origem dos terminais de comando.

### P6. Terminais de comando
- Hoje: uma sessão tmux cada, até 10 por aba.
- E1, E2: seguem. E3: fecham (a saída fica no histórico). E4, E5: voltam só com a foto. E6: saem.
- No serviço: sem PTY, redesenhados a partir do histórico. A lista de terminais abertos (número, título, registro) precisa ir para o disco.

### P7. "Religar sozinho"
- Hoje: marca no histórico; só roda depois de reinício e se `canAutoRestart` aceitar.
- No serviço: mesma regra, com o sinal de reinício da seção 4.

### P8. Dados da sessão
- Pasta, ambiente, conta do Claude, portas, título, última atividade, código de saída.
- Hoje: no tmux. A conta fica só na memória do app e vira "desconhecida" ao reabrir.
- No serviço: manifesto por sessão com nome, pasta, conta (só o rótulo), tamanho, criação e saída. O ambiente nunca vai para o disco.

## 3. Lacunas de hoje que o serviço deve fechar

- A foto é a cada 15 min: queda de energia perde até 15 min de tela. Proposta: gravar quando mudar, no máximo a cada 30 s.
- A foto e o histórico são gravados direto no arquivo; desligar no meio pode cortar. Usar arquivo temporário e `rename`, como o `writeJsonAtomically`.
- A cópia ao vivo da saída roda no processo do app: o que sai com o Bento fechado não é copiado.
- O fim de um comando de "Rodar de novo" não é acompanhado. No serviço, ele conhece o código de saída.

## 4. Riscos da troca

Hoje "houve reinício" significa: há abas e nenhuma sessão `bento_*` (`wasRebooted`). Com o serviço isso fica perigoso:

- **Serviço inacessível** (versão diferente, travado) pareceria reinício: telas duplicadas e comandos religados com os originais ainda rodando.
- **Primeira abertura depois da migração:** as sessões vivas estão no tmux, e o serviço está vazio. Mesmo efeito.

Regras:
- "Não consegui perguntar" é diferente de "não há sessões". Sem resposta, nada é restaurado nem religado.
- Reinício é decidido pelo identificador de boot do sistema, guardado junto das fotos, e não pela lista vazia.
- Na migração, enquanto houver sessão no tmux, a aba continua nele. Só sessão nova nasce no serviço.
- Criar sessão é idempotente pelo nome.

## 5. Critérios de aceite

Cada um vira teste sem janela, com serviço real em socket temporário.

- E1: fechar o cliente e reconectar mantém PID, tela, pasta e nomes.
- E2: cliente novo com serviço antigo conecta, ou avisa sem restaurar nada.
- E3: Claude encerrado volta com o mesmo id de conversa.
- E4: identificador de boot diferente restaura telas, marca interrompidos e religa só os marcados, uma vez.
- E5: serviço morto e reiniciado não duplica sessão nem comando.
- E6: não sobra processo, foto, histórico nem manifesto.
- Migração: com sessões no tmux, nada é duplicado.
- Gravação interrompida: o arquivo anterior continua legível.
- Segredos: valor de `segredos.env` não aparece em foto, histórico nem manifesto.
