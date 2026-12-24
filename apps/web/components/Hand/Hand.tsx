import { Card } from '@/components/Card/Card';
import type { UiCard, UiHand } from '@/lib/uiTypes';

import styles from './Hand.module.css';

type HandProps = {
  hand: UiHand;
  selectedIndex?: number;
};

export function Hand({ hand, selectedIndex }: HandProps) {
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

  return (
    <ul className={styles.hand} aria-label="Your hand">
      {hand.cards.map((card: UiCard, index) => (
        <li
          key={`${card.sign}-${card.number}-${index}`}
          className={`${styles.slot} ${styles[`slot${index}`] ?? styles.slotDefault}${selectedIndex === index ? ` ${styles.slotSelected}` : ''}`}
        >
          <Card variant="face" card={card} selected={selectedIndex === index} />
        </li>
      ))}
    </ul>
  );
}
