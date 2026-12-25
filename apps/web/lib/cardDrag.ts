import type { UiCard, UiMove } from './uiTypes';

export type CardSpendSource =
  { kind: 'hand'; index: number } | { kind: 'deck' } | { kind: 'scratch'; pileIndex: number };

export type CardDropTarget =
  { kind: 'pile'; pileIndex: number } | { kind: 'scratch'; scratchIndex: number };

/** Drag callbacks for spendable cards; omit to render cards as not draggable. */
export type CardDragHandlers = {
  onDragStart: (card: UiCard, source: CardSpendSource) => void;
  onDragEnd: () => void;
};

/** Candidate move for dropping `card` from `source` onto `target`; null when the UI disallows it. */
export function moveFromDrag(
  card: UiCard,
  source: CardSpendSource,
  target: CardDropTarget,
): UiMove | null {
  if (target.kind === 'pile') {
    return { kind: 'playCard', pileIndex: target.pileIndex, card };
  }

  if (source.kind === 'deck') {
    return null;
  }

  if (source.kind === 'scratch' && source.pileIndex === target.scratchIndex) {
    return null;
  }

  return { kind: 'discard', scratchIndex: target.scratchIndex, card };
}
