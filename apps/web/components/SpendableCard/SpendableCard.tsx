import type { DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import type { CardSpendSource } from '@/lib/cardDrag';
import { sourcesEqual, startSpendableDrag } from '@/lib/spendableDrag';
import type { UiCard } from '@/lib/uiTypes';

type SpendableCardProps = {
  card: UiCard;
  source: CardSpendSource;
  draggable: boolean;
  draggingSource: CardSpendSource | null;
  onDragStart: (card: UiCard, source: CardSpendSource) => void;
  onDragEnd: () => void;
  selected?: boolean;
  highlighted?: boolean;
};

export function SpendableCard({
  card,
  source,
  draggable,
  draggingSource,
  onDragStart,
  onDragEnd,
  selected = false,
  highlighted = false,
}: SpendableCardProps) {
  const dragging = draggingSource !== null && sourcesEqual(draggingSource, source);

  return (
    <Card
      variant="face"
      card={card}
      selected={selected}
      highlighted={highlighted}
      draggable={draggable}
      dragging={dragging}
      onDragStart={(event: DragEvent<HTMLDivElement>) =>
        startSpendableDrag(event, card, source, draggable, onDragStart)
      }
      onDragEnd={() => onDragEnd()}
    />
  );
}
