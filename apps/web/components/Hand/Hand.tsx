import type { DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { CARD_DRAG_MIME, encodeCardDrag } from '@/lib/cardDrag';
import type { UiCard, UiHand } from '@/lib/uiTypes';

import styles from './Hand.module.css';

type HandProps = {
  hand: UiHand;
  selectedIndex?: number;
  draggableCards?: boolean;
  draggingIndex?: number | null;
  onCardDragStart?: (card: UiCard, handIndex: number) => void;
  onCardDragEnd?: () => void;
};

export function Hand({
  hand,
  selectedIndex,
  draggableCards = false,
  draggingIndex = null,
  onCardDragStart,
  onCardDragEnd,
}: HandProps) {
  if (hand.kind === 'hidden') {
    return (
      <ul className={styles.hand} aria-label={`Opponent hand, ${hand.count} cards`}>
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

  const handleDragStart =
    (card: UiCard, handIndex: number) => (event: DragEvent<HTMLDivElement>) => {
      if (!draggableCards) {
        event.preventDefault();
        return;
      }

      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(
        CARD_DRAG_MIME,
        encodeCardDrag({ sign: card.sign, number: card.number, handIndex }),
      );
      onCardDragStart?.(card, handIndex);
    };

  return (
    <ul className={styles.hand} aria-label="Your hand">
      {hand.cards.map((card: UiCard, index) => (
        <li
          key={`${card.sign}-${card.number}-${index}`}
          className={`${styles.slot} ${styles[`slot${index}`] ?? styles.slotDefault}${selectedIndex === index ? ` ${styles.slotSelected}` : ''}${draggingIndex === index ? ` ${styles.slotDragging}` : ''}`}
        >
          <Card
            variant="face"
            card={card}
            selected={selectedIndex === index}
            draggable={draggableCards}
            dragging={draggingIndex === index}
            onDragStart={handleDragStart(card, index)}
            onDragEnd={() => onCardDragEnd?.()}
          />
        </li>
      ))}
    </ul>
  );
}
