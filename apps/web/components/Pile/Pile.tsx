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

const REVEAL_STACK_STEP_PX = 8;

type PileProps = {
  cards: UiCard[];
  label?: string;
  highlighted?: boolean;
  compact?: boolean;
  /** Show every card face with a vertical offset (scratch piles). */
  revealStack?: boolean;
  dropTarget?: PileDropTarget;
  spendableTop?: SpendableTop;
};

export function Pile({
  cards,
  label,
  highlighted = false,
  compact = false,
  revealStack = false,
  dropTarget,
  spendableTop,
}: PileProps) {
  const depth = cards.length;
  const stackMinHeight =
    revealStack && depth > 0 ? 64 + (depth - 1) * REVEAL_STACK_STEP_PX : undefined;

  const dropClass =
    dropTarget?.active && dropTarget.canAccept
      ? ` ${styles.dropAccept}`
      : dropTarget?.active && !dropTarget.canAccept
        ? ` ${styles.dropReject}`
        : '';

  return (
    <div
      className={`${styles.pile}${compact ? ` ${styles.compact}` : ''}${highlighted ? ` ${styles.highlighted}` : ''}${dropClass}`}
      aria-label={label ?? (depth > 0 ? `Pile of ${depth} cards` : 'Empty pile')}
    >
      <div
        className={`${styles.stack}${revealStack ? ` ${styles.stackReveal}` : ''}`}
        style={stackMinHeight !== undefined ? { minHeight: stackMinHeight } : undefined}
      >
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
                const presetLayer =
                  !revealStack && layerIndex < 6
                    ? (styles[`layer${layerIndex}` as keyof typeof styles] as string | undefined)
                    : undefined;
                const layerStyle = revealStack
                  ? {
                      top: layerIndex * REVEAL_STACK_STEP_PX,
                      zIndex: depth - layerIndex,
                    }
                  : undefined;

                return (
                  <div
                    key={`${card.sign}-${card.number}-${layerIndex}`}
                    className={`${styles.layer}${presetLayer ? ` ${presetLayer}` : ''}${isTop ? ` ${styles.top}` : ''}`}
                    style={layerStyle}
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
                    ) : isTop || revealStack ? (
                      <Card variant="face" card={card} highlighted={isTop && highlighted} />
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
