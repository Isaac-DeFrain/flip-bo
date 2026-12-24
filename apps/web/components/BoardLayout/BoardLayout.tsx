'use client';

import { useCallback, useMemo, useState, type DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { Hand } from '@/components/Hand/Hand';
import { PassScreen } from '@/components/PassScreen/PassScreen';
import { Pile } from '@/components/Pile/Pile';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import { WinScreen } from '@/components/WinScreen/WinScreen';
import { canInteractAsViewer, winnerSeat } from '@/lib/boardActions';
import { cardFromDragPayload, decodeCardDrag, type CardSpendSource } from '@/lib/cardDrag';
import { readCardDragData } from '@/lib/setCardDragData';
import { DEMO_MAX_PILES } from '@/lib/demoRules';
import { validPlayOnPile } from '@/lib/playRules';
import { clampScratchSlotCount, isScratchDiscardTarget, padScratchPiles } from '@/lib/scratchPiles';
import type { BoardSnapshot, PilePublic, UiCard } from '@/lib/uiTypes';

import styles from './BoardLayout.module.css';

type BoardLayoutProps = {
  snapshot: BoardSnapshot;
  showPassScreen?: boolean;
  onPassContinue?: () => void;
  interactive?: boolean;
  onPlayToPile?: (source: CardSpendSource, pileIndex: number) => boolean;
  onDiscardToScratch?: (source: CardSpendSource, scratchIndex: number) => boolean;
  onPlayAgain?: () => void;
};

function TablePile({ label, pile }: { label: string; pile: PilePublic }) {
  if (pile.count === 0) {
    return <Pile cards={[]} label={label} />;
  }

  if (pile.top) {
    const under = pile.count > 1 ? Array.from({ length: pile.count - 1 }, () => pile.top!) : [];
    return <Pile cards={[pile.top, ...under]} label={label} />;
  }

  return (
    <div className={styles.hiddenStack} aria-label={`${label}, ${pile.count} cards`}>
      <Card variant="back" />
      <span className={styles.stackCount}>{pile.count}</span>
    </div>
  );
}

type DragSession = {
  draggingSource: CardSpendSource | null;
  onCardDragStart: (card: UiCard, source: CardSpendSource) => void;
  onCardDragEnd: () => void;
};

function PlayerDeckStack({
  deck,
  draggable,
  drag,
}: {
  deck: UiCard[];
  draggable: boolean;
  drag: DragSession;
}) {
  const count = deck.length;
  const top = deck[0];
  const source: CardSpendSource = { kind: 'deck' };

  return (
    <div className={styles.playerDeckArea} aria-label="Player deck">
      <div className={styles.playerDeckStack}>
        {count === 0 || !top ? (
          <div className={styles.emptyDeck} aria-label="Empty player deck" />
        ) : (
          <>
            <SpendableCard
              card={top}
              source={source}
              draggable={draggable}
              draggingSource={drag.draggingSource}
              onDragStart={drag.onCardDragStart}
              onDragEnd={drag.onCardDragEnd}
            />
            {count > 1 ? <span className={styles.deckCount}>{count}</span> : null}
          </>
        )}
      </div>
    </div>
  );
}

function PlayerRow({
  row,
  align,
  isViewer,
  isCurrent,
  drag,
  scratchDrops,
  dragOverScratchIndex,
  hideHands,
}: {
  row: BoardSnapshot['topPlayer'];
  align: 'top' | 'bottom';
  isViewer: boolean;
  isCurrent: boolean;
  hideHands: boolean;
  drag?: DragSession;
  scratchDrops?: {
    active: boolean;
    canAcceptAt: (scratchIndex: number) => boolean;
    onDragOver: (scratchIndex: number) => (event: DragEvent<HTMLDivElement>) => void;
    onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
    onDrop: (scratchIndex: number) => (event: DragEvent<HTMLDivElement>) => void;
  };
  dragOverScratchIndex?: number | null;
}) {
  const scratchPiles = padScratchPiles(row.scratchPiles);
  const hand =
    hideHands || row.hand.kind === 'hidden'
      ? {
          kind: 'hidden' as const,
          count: row.hand.kind === 'visible' ? row.hand.cards.length : row.hand.count,
        }
      : isViewer
        ? row.hand
        : { kind: 'hidden' as const, count: row.hand.cards.length };

  const canSpend = Boolean(drag && isViewer && isCurrent && !hideHands && hand.kind === 'visible');

  const idleDrag: DragSession = {
    draggingSource: null,
    onCardDragStart: () => undefined,
    onCardDragEnd: () => undefined,
  };

  return (
    <div
      className={`${styles.playerRow} ${align === 'top' ? styles.rowTop : styles.rowBottom}${isCurrent ? ` ${styles.playerRowActive}` : ''}`}
    >
      <div className={styles.playerIdentity}>
        <span className={styles.playerLabel}>P{row.seat}</span>
        <PlayerDeckStack deck={row.playerDeck} draggable={canSpend} drag={drag ?? idleDrag} />
      </div>
      <div className={styles.scratchArea} aria-label="Scratch piles">
        <div className={styles.scratchStacks}>
          {Array.from({ length: DEMO_MAX_PILES }, (_, scratchIndex) => {
            const scratchTop = scratchPiles[scratchIndex]?.[0];
            const scratchSource: CardSpendSource = { kind: 'scratch', pileIndex: scratchIndex };
            return (
              <div key={`scratch-${row.seat}-${scratchIndex}`} className={styles.scratchSlot}>
                <Pile
                  compact
                  revealStack
                  cards={scratchPiles[scratchIndex] ?? []}
                  highlighted={dragOverScratchIndex === scratchIndex}
                  dropTarget={
                    scratchDrops && isViewer && isCurrent
                      ? {
                          active: scratchDrops.active,
                          canAccept: scratchDrops.active && scratchDrops.canAcceptAt(scratchIndex),
                          onDragOver: scratchDrops.onDragOver(scratchIndex),
                          onDragLeave: scratchDrops.onDragLeave,
                          onDrop: scratchDrops.onDrop(scratchIndex),
                        }
                      : undefined
                  }
                  spendableTop={
                    canSpend && scratchTop && drag
                      ? {
                          card: scratchTop,
                          source: scratchSource,
                          draggable: true,
                          draggingSource: drag.draggingSource,
                          onDragStart: drag.onCardDragStart,
                          onDragEnd: drag.onCardDragEnd,
                        }
                      : undefined
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles.handArea}>
        <Hand
          hand={hand}
          overlapTight
          draggableCards={canSpend}
          draggingSource={canSpend ? (drag?.draggingSource ?? null) : null}
          onCardDragStart={drag?.onCardDragStart}
          onCardDragEnd={drag?.onCardDragEnd}
        />
      </div>
    </div>
  );
}

export function BoardLayout({
  snapshot,
  showPassScreen = false,
  onPassContinue,
  interactive = false,
  onPlayToPile,
  onDiscardToScratch,
  onPlayAgain,
}: BoardLayoutProps) {
  const passPlayer = snapshot.currentPlayerSeat;
  const winner = winnerSeat(snapshot);
  const bottomIsViewer = snapshot.bottomPlayer.seat === snapshot.viewerSeat;
  const privacyScreen = showPassScreen || winner !== null;

  const [draggedCard, setDraggedCard] = useState<UiCard | null>(null);
  const [draggingSource, setDraggingSource] = useState<CardSpendSource | null>(null);
  const [dragOverPile, setDragOverPile] = useState<number | null>(null);
  const [dragOverScratchIndex, setDragOverScratchIndex] = useState<number | null>(null);

  const canDrag =
    !privacyScreen &&
    interactive &&
    canInteractAsViewer(snapshot) &&
    Boolean(onPlayToPile && onDiscardToScratch);

  const validPileMask = useMemo(() => {
    if (!draggedCard) {
      return [];
    }
    return snapshot.playedPiles.map((pile) => validPlayOnPile(pile, draggedCard));
  }, [draggedCard, snapshot.playedPiles]);

  const clearDrag = useCallback(() => {
    setDraggedCard(null);
    setDraggingSource(null);
    setDragOverPile(null);
    setDragOverScratchIndex(null);
  }, []);

  const scheduleClearDrag = useCallback(() => {
    window.setTimeout(() => clearDrag(), 0);
  }, [clearDrag]);

  const onCardDragStart = useCallback((card: UiCard, source: CardSpendSource) => {
    setDraggedCard(card);
    setDraggingSource(source);
  }, []);

  const dragSession: DragSession | undefined = canDrag
    ? {
        draggingSource,
        onCardDragStart,
        onCardDragEnd: scheduleClearDrag,
      }
    : undefined;

  const parseDropPayload = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const raw = readCardDragData(event.dataTransfer);
    return decodeCardDrag(raw);
  }, []);

  const handlePileDragOver = useCallback(
    (pileIndex: number) => (event: DragEvent<HTMLDivElement>) => {
      if (!draggedCard) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = validPileMask[pileIndex] ? 'move' : 'none';
      setDragOverPile(pileIndex);
      setDragOverScratchIndex(null);
    },
    [draggedCard, validPileMask],
  );

  const handlePileDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) {
      return;
    }
    setDragOverPile(null);
  }, []);

  const handlePileDrop = useCallback(
    (pileIndex: number) => (event: DragEvent<HTMLDivElement>) => {
      setDragOverPile(null);
      const payload = parseDropPayload(event);
      if (!payload || !onPlayToPile) {
        clearDrag();
        return;
      }

      const pile = snapshot.playedPiles[pileIndex];
      const card = cardFromDragPayload(payload);
      if (!pile || !validPlayOnPile(pile, card)) {
        clearDrag();
        return;
      }

      onPlayToPile(payload.source, pileIndex);
      clearDrag();
    },
    [clearDrag, onPlayToPile, parseDropPayload, snapshot.playedPiles],
  );

  const handleScratchDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) {
      return;
    }
    setDragOverScratchIndex(null);
  }, []);

  const viewerScratchRow = bottomIsViewer ? snapshot.bottomPlayer : snapshot.topPlayer;
  const viewerScratchSlotCount = clampScratchSlotCount(
    viewerScratchRow.scratchSlotCount,
    padScratchPiles(viewerScratchRow.scratchPiles),
  );

  const scratchDropsForViewer = canDrag
    ? {
        active: draggedCard !== null,
        canAcceptAt: (scratchIndex: number) => {
          if (!draggedCard || draggingSource?.kind === 'deck') {
            return false;
          }

          return isScratchDiscardTarget(scratchIndex, viewerScratchSlotCount);
        },
        onDragOver: (scratchIndex: number) => (event: DragEvent<HTMLDivElement>) => {
          if (!draggedCard || draggingSource?.kind === 'deck') {
            return;
          }

          event.preventDefault();
          const accept = isScratchDiscardTarget(scratchIndex, viewerScratchSlotCount);
          event.dataTransfer.dropEffect = accept ? 'move' : 'none';
          setDragOverScratchIndex(scratchIndex);
          setDragOverPile(null);
        },
        onDragLeave: handleScratchDragLeave,
        onDrop: (scratchIndex: number) => (event: DragEvent<HTMLDivElement>) => {
          setDragOverScratchIndex(null);
          const payload = parseDropPayload(event);
          if (!payload || !onDiscardToScratch || payload.source.kind === 'deck') {
            clearDrag();
            return;
          }

          onDiscardToScratch(payload.source, scratchIndex);
          clearDrag();
        },
      }
    : undefined;

  return (
    <div className={styles.board}>
      <PlayerRow
        row={snapshot.topPlayer}
        align="top"
        isViewer={!bottomIsViewer}
        isCurrent={snapshot.topPlayer.seat === snapshot.currentPlayerSeat}
        drag={dragSession}
        scratchDrops={!bottomIsViewer ? scratchDropsForViewer : undefined}
        dragOverScratchIndex={!bottomIsViewer ? dragOverScratchIndex : null}
        hideHands={privacyScreen}
      />
      <div className={styles.table} aria-label="Table piles">
        <div className={styles.playedPiles}>
          {snapshot.playedPiles.map((pile, index) => (
            <Pile
              key={`played-${index}`}
              cards={pile}
              highlighted={Boolean(draggedCard && validPileMask[index] && dragOverPile !== index)}
              dropTarget={
                canDrag
                  ? {
                      active: draggedCard !== null,
                      canAccept: Boolean(draggedCard && validPileMask[index]),
                      onDragOver: handlePileDragOver(index),
                      onDragLeave: handlePileDragLeave,
                      onDrop: handlePileDrop(index),
                    }
                  : undefined
              }
            />
          ))}
        </div>
        <div className={styles.deckArea}>
          <TablePile label="draw" pile={{ count: snapshot.drawPile.length }} />
        </div>
      </div>
      <PlayerRow
        row={snapshot.bottomPlayer}
        align="bottom"
        isViewer={bottomIsViewer}
        isCurrent={snapshot.bottomPlayer.seat === snapshot.currentPlayerSeat}
        drag={dragSession}
        scratchDrops={bottomIsViewer ? scratchDropsForViewer : undefined}
        dragOverScratchIndex={bottomIsViewer ? dragOverScratchIndex : null}
        hideHands={privacyScreen}
      />
      {winner !== null && onPlayAgain ? (
        <WinScreen playerNumber={winner} onPlayAgain={onPlayAgain} />
      ) : showPassScreen && onPassContinue ? (
        <PassScreen playerNumber={passPlayer} onContinue={onPassContinue} />
      ) : null}
    </div>
  );
}
