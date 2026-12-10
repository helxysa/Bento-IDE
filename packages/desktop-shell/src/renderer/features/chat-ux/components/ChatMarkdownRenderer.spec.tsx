import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';
import { toRunnableCommand } from './DraculaCodeBlock';

describe('ChatMarkdownRenderer — comandos clicáveis', () => {
  it('comando de shell vira botão quando há tratador de clique', () => {
    const html = renderToStaticMarkup(
      <ChatMarkdownRenderer content="rode `yarn dev` para subir" onCommandClick={() => undefined} />
    );
    expect(html).toContain('data-testid="chat-command-chip"');
    expect(html).toContain('yarn dev');
  });

  it('sem tratador, ou para comando de barra do chat, continua só texto', () => {
    const semTratador = renderToStaticMarkup(<ChatMarkdownRenderer content="rode `yarn dev`" />);
    expect(semTratador).not.toContain('chat-command-chip');
    const barra = renderToStaticMarkup(
      <ChatMarkdownRenderer content="use `/compact`" onCommandClick={() => undefined} />
    );
    expect(barra).not.toContain('chat-command-chip');
  });

  it('bloco bash ganha Executar; bloco de outra linguagem não', () => {
    const bash = renderToStaticMarkup(
      <ChatMarkdownRenderer content={'```bash\nyarn dev\n```'} onCommandClick={() => undefined} />
    );
    expect(bash).toContain('chat-run-block-button');
    const ts = renderToStaticMarkup(
      <ChatMarkdownRenderer content={'```ts\nconst a = 1;\n```'} onCommandClick={() => undefined} />
    );
    expect(ts).not.toContain('chat-run-block-button');
  });

  it('toRunnableCommand tira prompt, comentário e linha vazia', () => {
    expect(toRunnableCommand('# sobe\n$ yarn dev\n\nyarn test')).toBe('yarn dev\nyarn test');
  });
});
