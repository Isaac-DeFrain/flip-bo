import { Card } from '@/components/Card/Card';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import type { CardDragHandlers } from '@/lib/cardDrag';
import type { UiCard, UiHand } from '@/lib/uiTypes';

import styles from './Hand.module.css';

type HandProps = {
  hand: UiHand;
  selectedIndex?: number;
  overlapTight?: boolean;
  drag?: CardDragHandlers;
};

export function Hand({ hand, selectedIndex, overlapTight = false, drag }: HandProps) {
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
      {hand.cards.map((card: UiCard, index) => (
        <li
          key={`${card.sign}-${card.number}-${index}`}
          className={`${styles.slot} ${styles[`slot${index}`] ?? styles.slotDefault}${selectedIndex === index ? ` ${styles.slotSelected}` : ''}`}
        >
          <SpendableCard
            card={card}
            source={{ kind: 'hand', index }}
            drag={drag}
            selected={selectedIndex === index}
          />
        </li>
      ))}
    </ul>
  );
}
