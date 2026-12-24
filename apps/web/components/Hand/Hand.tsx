import { Card } from '@/components/Card/Card';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import type { CardSpendSource } from '@/lib/cardDrag';
import type { UiCard, UiHand } from '@/lib/uiTypes';

import styles from './Hand.module.css';

type HandProps = {
  hand: UiHand;
  selectedIndex?: number;
  overlapTight?: boolean;
  draggableCards?: boolean;
  draggingSource?: CardSpendSource | null;
  onCardDragStart?: (card: UiCard, source: CardSpendSource) => void;
  onCardDragEnd?: () => void;
};

export function Hand({
  hand,
  selectedIndex,
  overlapTight = false,
  draggableCards = false,
  draggingSource = null,
  onCardDragStart,
  onCardDragEnd,
}: HandProps) {
  const handClass = `${styles.hand}${overlapTight ? ` ${styles.overlapTight}` : ''}`;

  if (hand.kind === 'hidden') {
    return (
      <ul className={handClass} aria-label={`Opponent hand, ${hand.count} cards`}>
        {Array.from({ length: hand.count }, (_, index) => (
          <li
            key={`back-${index}`}
            className={`${styles.slot} ${styles[`slot${index}`] ?? styles.slotDefault}`}
          >
            <Card variant="back" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className={handClass} aria-label="Your hand">
      {hand.cards.map((card: UiCard, index) => {
        const source: CardSpendSource = { kind: 'hand', index };
        const dragging =
          draggingSource !== null &&
          draggingSource.kind === 'hand' &&
          draggingSource.index === index;

        return (
          <li
            key={`${card.sign}-${card.number}-${index}`}
            className={`${styles.slot} ${styles[`slot${index}`] ?? styles.slotDefault}${selectedIndex === index ? ` ${styles.slotSelected}` : ''}${dragging ? ` ${styles.slotDragging}` : ''}`}
          >
            <SpendableCard
              card={card}
              source={source}
              draggable={draggableCards}
              draggingSource={draggingSource}
              selected={selectedIndex === index}
              onDragStart={onCardDragStart ?? (() => undefined)}
              onDragEnd={() => onCardDragEnd?.()}
            />
          </li>
        );
      })}
    </ul>
  );
}
