import type { DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { formatCardLabel } from '@/lib/cardDisplay';
import type { CardDragHandlers, CardSpendSource } from '@/lib/cardDrag';
import type { UiCard } from '@/lib/uiTypes';

type SpendableCardProps = {
  card: UiCard;
  source: CardSpendSource;
  drag?: CardDragHandlers;
  selected?: boolean;
};

export function SpendableCard({ card, source, drag, selected = false }: SpendableCardProps) {
  if (!drag) {
    return <Card variant="face" card={card} selected={selected} />;
  }

  const onDragStart = (event: DragEvent<HTMLDivElement>) => {
    event.dataTransfer.effectAllowed = 'move';
    // Firefox only starts a drag when data is set.
    event.dataTransfer.setData('text/plain', formatCardLabel(card));
    drag.onDragStart(card, source);
  };

  return (
    <Card
      variant="face"
      card={card}
      selected={selected}
      draggable
      onDragStart={onDragStart}
      onDragEnd={drag.onDragEnd}
    />
  );
}
