import type { DragEvent } from 'react';

import { formatCardLabel } from '@/lib/cardDisplay';
import type { UiCard } from '@/lib/uiTypes';

import styles from './Card.module.css';

type CardProps = {
  variant: 'face' | 'back';
  card?: UiCard;
  selected?: boolean;
  highlighted?: boolean;
  draggable?: boolean;
  dragging?: boolean;
  onDragStart?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: (event: DragEvent<HTMLDivElement>) => void;
};

export function Card({
  variant,
  card,
  selected = false,
  highlighted = false,
  draggable = false,
  dragging = false,
  onDragStart,
  onDragEnd,
}: CardProps) {
  if (variant === 'back') {
    return (
      <div
        className={`${styles.card} ${styles.back} pixelArt${selected ? ` ${styles.selected}` : ''}${highlighted ? ` ${styles.highlighted}` : ''}${dragging ? ` ${styles.dragging}` : ''}`}
        aria-label="Hidden card"
        draggable={draggable}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      />
    );
  }

  if (!card) {
    return null;
  }

  const signClass = card.sign === 'pos' ? styles.pos : styles.neg;

  return (
    <div
      className={`${styles.card} ${styles.face} ${signClass}${draggable ? ` ${styles.draggable}` : ''}${selected ? ` ${styles.selected}` : ''}${highlighted ? ` ${styles.highlighted}` : ''}${dragging ? ` ${styles.dragging}` : ''}`}
      aria-label={formatCardLabel(card)}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <span className={styles.corner} aria-hidden="true">
        <span className={styles.cornerNumber}>{card.number}</span>
      </span>
      <span className={styles.centerNumber} aria-hidden="true">
        {card.number}
      </span>
    </div>
  );
}
