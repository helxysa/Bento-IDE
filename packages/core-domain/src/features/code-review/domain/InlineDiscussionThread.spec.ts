import { describe, expect, it } from 'vitest';
import { DispatchBatchReviewUseCase } from '../application/DispatchBatchReviewUseCase';
import { SendDiscussionToAgentUseCase } from '../application/SendDiscussionToAgentUseCase';
import { CodeLineAnchor, InvalidCodeLineAnchorError } from './CodeLineAnchor';
import {
  EmptyDiscussionMessageError,
  InlineDiscussionThread
} from './InlineDiscussionThread';

describe('Start Discussion (Domínio OOP & Batch Review)', () => {
  it('valida CodeLineAnchor, gerencia ciclo open/resolved e gera prompt cirúrgico em lote', () => {
    const badAnchor = CodeLineAnchor.create({
      filePath: 'src/app.ts',
      startLine: 10,
      endLine: 5,
      selectedSnippet: ''
    });
    expect(badAnchor.ok).toBe(false);
    if (!badAnchor.ok) {
      expect(badAnchor.error).toBeInstanceOf(InvalidCodeLineAnchorError);
    }

    const anchor1 = CodeLineAnchor.create({
      filePath: 'src/app.ts',
      startLine: 12,
      endLine: 12,
      selectedSnippet: 'const total = a + b;'
    });
    const anchor2 = CodeLineAnchor.create({
      filePath: 'src/utils.ts',
      startLine: 4,
      endLine: 6,
      selectedSnippet: 'export function run() {}'
    });
    expect(anchor1.ok && anchor2.ok).toBe(true);
    if (!anchor1.ok || !anchor2.ok) {
      return;
    }

    const emptyThread = InlineDiscussionThread.create({
      id: 't-0',
      anchor: anchor1.value,
      firstMessageId: 'm-0',
      firstMessageContent: '   '
    });
    expect(emptyThread.ok).toBe(false);
    if (!emptyThread.ok) {
      expect(emptyThread.error).toBeInstanceOf(EmptyDiscussionMessageError);
    }

    const t1 = InlineDiscussionThread.create({
      id: 't-1',
      anchor: anchor1.value,
      firstMessageId: 'm-1',
      firstMessageContent: 'Extrair cálculo para domínio OOP'
    });
    const t2 = InlineDiscussionThread.create({
      id: 't-2',
      anchor: anchor2.value,
      firstMessageId: 'm-2',
      firstMessageContent: 'Renomear run para execute'
    });
    if (!t1.ok || !t2.ok) {
      return;
    }

    t1.value.addReply('m-3', 'agent', 'Posso criar um método na entidade.');
    t2.value.resolve();

    const singlePrompt = new SendDiscussionToAgentUseCase().execute(t1.value);
    expect(singlePrompt).toContain('src/app.ts:12');
    expect(singlePrompt).toContain('Extrair cálculo para domínio OOP');

    const batch = new DispatchBatchReviewUseCase().execute([t1.value, t2.value]);
    expect(batch.openThreadCount).toBe(1);
    expect(batch.prompt).toContain('src/app.ts:12');
    expect(batch.prompt).not.toContain('src/utils.ts:4-6');
  });
});
