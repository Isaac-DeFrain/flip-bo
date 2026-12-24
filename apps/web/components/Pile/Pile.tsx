import type { DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import type { CardSpendSource } from '@/lib/cardDrag';
import type { UiCard } from '@/lib/uiTypes';

import styles from './Pile.module.css';

type PileDropTarget = {
  active: boolean;
  canAccept: boolean;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
};

type SpendableTop = {
  card: UiCard;
  source: CardSpendSource;
  draggable: boolean;
  draggingSource: CardSpendSource | null;
  onDragStart: (card: UiCard, source: CardSpendSource) => void;
  onDragEnd: () => void;
};

type PileProps = {
  cards: UiCard[];
  label?: string;
  highlighted?: boolean;
  dropTarget?: PileDropTarget;
  spendableTop?: SpendableTop;
};

export function Pile({ cards, label, highlighted = false, dropTarget, spendableTop }: PileProps) {
  const depth = cards.length;

  const dropClass =
    dropTarget?.active && dropTarget.canAccept
      ? ` ${styles.dropAccept}`
      : dropTarget?.active && !dropTarget.canAccept
        ? ` ${styles.dropReject}`
        : '';

  return (
    <div
      className={`${styles.pile}${highlighted ? ` ${styles.highlighted}` : ''}${dropClass}`}
      aria-label={label ?? (depth > 0 ? `Pile of ${depth} cards` : 'Empty pile')}
    >
      {label ? <span className={styles.label}>{label}</span> : null}
      <div className={styles.stack}>
        {dropTarget?.active ? (
          <div
            className={styles.dropLayer}
            onDragOver={dropTarget.onDragOver}
            onDragLeave={dropTarget.onDragLeave}
            onDrop={dropTarget.onDrop}
          />
        ) : null}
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
                    {isTop && spendableTop ? (
                      <SpendableCard
                        card={spendableTop.card}
                        source={spendableTop.source}
                        draggable={spendableTop.draggable}
                        draggingSource={spendableTop.draggingSource}
                        highlighted={highlighted}
                        onDragStart={spendableTop.onDragStart}
                        onDragEnd={spendableTop.onDragEnd}
                      />
                    ) : isTop ? (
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
