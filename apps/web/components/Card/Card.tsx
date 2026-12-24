import { formatCardLabel, signGlyph, signShapeClass } from '@/lib/cardDisplay';
import type { UiCard } from '@/lib/uiTypes';

import styles from './Card.module.css';

type CardProps = {
  variant: 'face' | 'back';
  card?: UiCard;
  selected?: boolean;
  highlighted?: boolean;
};

export function Card({ variant, card, selected = false, highlighted = false }: CardProps) {
  if (variant === 'back') {
    return (
      <div
        className={`${styles.card} ${styles.back} pixelArt${selected ? ` ${styles.selected}` : ''}${highlighted ? ` ${styles.highlighted}` : ''}`}
        aria-label="Hidden card"
      />
    );
  }

  if (!card) {
    return null;
  }

  const signClass = card.sign === 'pos' ? styles.pos : styles.neg;
  const shapeClass = styles[signShapeClass(card.sign)];

  return (
    <div
      className={`${styles.card} ${styles.face} ${signClass}${selected ? ` ${styles.selected}` : ''}${highlighted ? ` ${styles.highlighted}` : ''}`}
      aria-label={formatCardLabel(card)}
    >
      <span className={`${styles.corner} ${shapeClass}`} aria-hidden="true">
        <span className={styles.cornerNumber}>{card.number}</span>
        <span className={styles.cornerSign}>{signGlyph(card.sign)}</span>
      </span>
      <span className={styles.centerNumber} aria-hidden="true">
        {card.number}
      </span>
    </div>
  );
}
