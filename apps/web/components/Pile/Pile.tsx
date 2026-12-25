import { Card } from '@/components/Card/Card';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import type { CardDragHandlers, CardSpendSource } from '@/lib/cardDrag';
import { scratchStackRuns } from '@/lib/scratchPiles';
import type { UiCard } from '@/lib/uiTypes';

import styles from './Pile.module.css';

/** Makes the top card draggable as a spend from `source`. */
type SpendableTop = {
  source: CardSpendSource;
  drag: CardDragHandlers;
};

/**
 * Vertical offset per card in a reveal stack; the top card sits lowest, leaving the corner index
 * (2px border + 3px offset + 8px glyph) of each card below visible.
 */
const REVEAL_STACK_STEP_PX = 14;

type PileProps = {
  cards: UiCard[];
  label?: string;
  compact?: boolean;
  /** Show every card face with a vertical offset (scratch piles). */
  revealStack?: boolean;
  spendableTop?: SpendableTop;
};

export function Pile({
  cards,
  label,
  compact = false,
  revealStack = false,
  spendableTop,
}: PileProps) {
  const depth = cards.length;
  const revealRuns = revealStack && depth > 0 ? scratchStackRuns(cards) : null;
  const layerCount = revealRuns ? revealRuns.length : depth;
  const stackMinHeight =
    revealStack && layerCount > 0 ? 64 + (layerCount - 1) * REVEAL_STACK_STEP_PX : undefined;

  return (
    <div
      className={`${styles.pile}${compact ? ` ${styles.compact}` : ''}`}
      aria-label={label ?? (depth > 0 ? `Pile of ${depth} cards` : 'Empty pile')}
    >
      <div
        className={`${styles.stack}${revealStack ? ` ${styles.stackReveal}` : ''}`}
        style={stackMinHeight !== undefined ? { minHeight: stackMinHeight } : undefined}
      >
        {depth === 0 ? <div className={styles.emptySlot} aria-hidden="true" /> : null}
        {revealRuns
          ? revealRuns
              .slice()
              .reverse()
              .map((run, reverseIndex) => {
                const layerIndex = layerCount - 1 - reverseIndex;
                const isTop = layerIndex === 0;

                return (
                  <div
                    key={`${run.card.sign}-${run.card.number}-run-${layerIndex}`}
                    className={`${styles.layer}${isTop ? ` ${styles.top}` : ''}`}
                    style={{
                      top: (layerCount - 1 - layerIndex) * REVEAL_STACK_STEP_PX,
                      zIndex: isTop ? 20 : layerCount - layerIndex,
                    }}
                  >
                    <div className={styles.layerFace}>
                      {isTop && spendableTop ? (
                        <SpendableCard
                          card={run.card}
                          source={spendableTop.source}
                          drag={spendableTop.drag}
                        />
                      ) : (
                        <Card variant="face" card={run.card} />
                      )}
                      {run.count > 1 ? (
                        <span className={styles.runCount} aria-hidden="true">
                          {run.count}
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })
          : null}
        {!revealRuns && depth > 0
          ? cards
              .slice()
              .reverse()
              .map((card, reverseIndex) => {
                const layerIndex = depth - 1 - reverseIndex;
                const isTop = layerIndex === 0;
                const presetLayer =
                  layerIndex < 6
                    ? (styles[`layer${layerIndex}` as keyof typeof styles] as string | undefined)
                    : undefined;

                return (
                  <div
                    key={`${card.sign}-${card.number}-${layerIndex}`}
                    className={`${styles.layer}${presetLayer ? ` ${presetLayer}` : ''}${isTop ? ` ${styles.top}` : ''}`}
                  >
                    {isTop && spendableTop ? (
                      <SpendableCard
                        card={card}
                        source={spendableTop.source}
                        drag={spendableTop.drag}
                      />
                    ) : isTop ? (
                      <Card variant="face" card={card} />
                    ) : (
                      <div className={styles.peek} aria-hidden="true" />
                    )}
                  </div>
                );
              })
          : null}
      </div>
    </div>
  );
}
