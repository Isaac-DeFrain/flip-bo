import type { DragEvent } from 'react';

import type { CardSpendSource } from './cardDrag';
import { setCardDragData } from './setCardDragData';
import type { UiCard } from './uiTypes';

export function sourcesEqual(a: CardSpendSource, b: CardSpendSource): boolean {
  if (a.kind !== b.kind) {
    return false;
  }
  if (a.kind === 'hand' && b.kind === 'hand') {
    return a.index === b.index;
  }
  if (a.kind === 'scratch' && b.kind === 'scratch') {
    return a.pileIndex === b.pileIndex;
  }
  return true;
}

export function startSpendableDrag(
  event: DragEvent<HTMLDivElement>,
  card: UiCard,
  source: CardSpendSource,
  enabled: boolean,
  onStart: (card: UiCard, source: CardSpendSource) => void,
): void {
  if (!enabled) {
    event.preventDefault();
    return;
  }

  event.dataTransfer.effectAllowed = 'move';
  setCardDragData(event.dataTransfer, {
    sign: card.sign,
    number: card.number,
    source,
  });
  onStart(card, source);
}
