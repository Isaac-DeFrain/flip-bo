import { Card } from '@/components/Card/Card';
import type { UiCard } from '@/lib/uiTypes';

import styles from './Pile.module.css';

type PileProps = {
  cards: UiCard[];
  label?: string;
  highlighted?: boolean;
};

export function Pile({ cards, label, highlighted = false }: PileProps) {
  const depth = cards.length;
  const top = cards[0];

  return (
    <div
      className={`${styles.pile}${highlighted ? ` ${styles.highlighted}` : ''}`}
      aria-label={label ?? (depth > 0 ? `Pile of ${depth} cards` : 'Empty pile')}
    >
      {label ? <span className={styles.label}>{label}</span> : null}
      <div className={styles.stack}>
        {depth === 0 ? <div className={styles.emptySlot} aria-hidden="true" /> : null}
        {depth > 0
          ? cards
              .slice()
              .reverse()
              .map((card, reverseIndex) => {
                const layerIndex = depth - 1 - reverseIndex;
                const isTop = layerIndex === 0;
                return (
                  <div
                    key={`${card.sign}-${card.number}-${layerIndex}`}
                    className={`${styles.layer} ${styles[`layer${layerIndex}`] ?? ''}${isTop ? ` ${styles.top}` : ''}`}
                  >
                    {isTop ? (
                      <Card variant="face" card={card} highlighted={highlighted} />
                    ) : (
                      <div className={styles.peek} aria-hidden="true" />
                    )}
                  </div>
                );
              })
          : null}
      </div>
      {depth > 1 ? <span className={styles.badge}>{depth}</span> : null}
    </div>
  );
}
