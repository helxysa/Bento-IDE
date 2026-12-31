import { describe, expect, it } from 'vitest';
import { applyCardSpacing, CARD_GAP_PX } from './cardSpacing';

describe('cartões: folga entre as áreas', () => {
  it('os splits passam a ter a folga', () => {
    const layouts = [{ spacing: 0 }, { spacing: 0 }];
    applyCardSpacing(layouts, CARD_GAP_PX);
    expect(layouts.map((layout) => layout.spacing)).toEqual([8, 8]);
  });
});
