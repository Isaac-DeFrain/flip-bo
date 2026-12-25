'use client';

import { useCallback, useMemo, useRef, useState, type DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { Hand } from '@/components/Hand/Hand';
import { PassScreen } from '@/components/PassScreen/PassScreen';
import { Pile } from '@/components/Pile/Pile';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import { WinScreen } from '@/components/WinScreen/WinScreen';
import { cardFromDragPayload, decodeCardDrag, type CardSpendSource } from '@/lib/cardDrag';
import { readCardDragData } from '@/lib/setCardDragData';
import { GAME_MAX_PILES } from '@/lib/gameConstants';
import {
  canInteractAsViewer,
  findLegalDiscardOnScratch,
  findLegalPlayOnPile,
  winnerSeat,
} from '@/lib/gameUi';
import { closestIndexToPoint } from '@/lib/closestDropTarget';
import { padScratchPiles } from '@/lib/scratchPiles';
import type { BoardSnapshot, PilePublic, PlayerRowState, UiCard } from '@/lib/uiTypes';

import styles from './BoardLayout.module.css';

type BoardLayoutProps = {
  snapshot: BoardSnapshot;
  showPassScreen?: boolean;
  onPassContinue?: () => void;
  interactive?: boolean;
  onPlayToPile?: (source: CardSpendSource, pileIndex: number, card: UiCard) => void;
  onDiscardToScratch?: (source: CardSpendSource, scratchIndex: number, card: UiCard) => void;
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
  deck: PlayerRowState['playerDeck'];
  draggable: boolean;
  drag: DragSession;
}) {
  const { top, count } = deck;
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
  scratchSlotRef,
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
    onDragOver: (event: DragEvent<HTMLDivElement>) => void;
    onDrop: (event: DragEvent<HTMLDivElement>) => void;
  };
  scratchSlotRef?: (scratchIndex: number) => (element: HTMLDivElement | null) => void;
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
        <div
          className={styles.scratchStacks}
          onDragOver={scratchDrops?.onDragOver}
          onDrop={scratchDrops?.onDrop}
        >
          {Array.from({ length: GAME_MAX_PILES }, (_, scratchIndex) => {
            const scratchTop = scratchPiles[scratchIndex]?.[0];
            const scratchSource: CardSpendSource = { kind: 'scratch', pileIndex: scratchIndex };
            return (
              <div
                key={`scratch-${row.seat}-${scratchIndex}`}
                ref={scratchSlotRef?.(scratchIndex)}
                className={styles.scratchSlot}
              >
                <Pile
                  compact
                  revealStack
                  cards={scratchPiles[scratchIndex] ?? []}
                  dropTarget={
                    scratchDrops && isViewer && isCurrent
                      ? {
                          active:
                            scratchDrops.active &&
                            !(
                              drag?.draggingSource?.kind === 'scratch' &&
                              drag.draggingSource.pileIndex === scratchIndex
                            ),
                          canAccept: scratchDrops.active && scratchDrops.canAcceptAt(scratchIndex),
                          onDragOver: scratchDrops.onDragOver,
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
  const playedPileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scratchSlotRefs = useRef<(HTMLDivElement | null)[]>([]);

  const playedPileRef = useCallback(
    (pileIndex: number) => (element: HTMLDivElement | null) => {
      playedPileRefs.current[pileIndex] = element;
    },
    [],
  );
  const scratchSlotRef = useCallback(
    (scratchIndex: number) => (element: HTMLDivElement | null) => {
      scratchSlotRefs.current[scratchIndex] = element;
    },
    [],
  );
  const canDrag =
    !privacyScreen &&
    interactive &&
    canInteractAsViewer(snapshot) &&
    Boolean(onPlayToPile && onDiscardToScratch);

  const validPileMask = useMemo(() => {
    if (!draggedCard) {
      return [];
    }

    return snapshot.playedPiles.map((_, index) =>
      findLegalPlayOnPile(snapshot.legalMoves, draggedCard, index),
    );
  }, [draggedCard, snapshot.legalMoves, snapshot.playedPiles]);

  const clearDrag = useCallback(() => {
    setDraggedCard(null);
    setDraggingSource(null);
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

  const closestPlayedPileIndex = useCallback((event: DragEvent<HTMLDivElement>) => {
    return closestIndexToPoint(event.clientX, event.clientY, playedPileRefs.current);
  }, []);

  const handlePlayedPilesDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!draggedCard) {
        return;
      }

      event.preventDefault();
      const pileIndex = closestPlayedPileIndex(event);
      const legal = pileIndex !== null && validPileMask[pileIndex];
      event.dataTransfer.dropEffect = legal ? 'move' : 'none';
    },
    [closestPlayedPileIndex, draggedCard, validPileMask],
  );

  const handlePlayedPilesDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const payload = parseDropPayload(event);
      const pileIndex = closestPlayedPileIndex(event);
      if (!payload || pileIndex === null || !onPlayToPile) {
        clearDrag();
        return;
      }

      const card = cardFromDragPayload(payload);
      if (!findLegalPlayOnPile(snapshot.legalMoves, card, pileIndex)) {
        clearDrag();
        return;
      }

      onPlayToPile(payload.source, pileIndex, card);
      clearDrag();
    },
    [clearDrag, closestPlayedPileIndex, onPlayToPile, parseDropPayload, snapshot.legalMoves],
  );

  const scratchDropsForViewer = canDrag
    ? {
        active: draggedCard !== null,
        canAcceptAt: (scratchIndex: number) => {
          if (!draggedCard || draggingSource?.kind === 'deck') {
            return false;
          }

          return findLegalDiscardOnScratch(snapshot.legalMoves, draggedCard, scratchIndex);
        },
        onDragOver: (event: DragEvent<HTMLDivElement>) => {
          if (!draggedCard || draggingSource?.kind === 'deck') {
            return;
          }

          event.preventDefault();
          const scratchIndex = closestIndexToPoint(
            event.clientX,
            event.clientY,
            scratchSlotRefs.current,
          );
          const accept =
            scratchIndex !== null &&
            findLegalDiscardOnScratch(snapshot.legalMoves, draggedCard, scratchIndex);
          event.dataTransfer.dropEffect = accept ? 'move' : 'none';
        },
        onDrop: (event: DragEvent<HTMLDivElement>) => {
          const payload = parseDropPayload(event);
          const scratchIndex = closestIndexToPoint(
            event.clientX,
            event.clientY,
            scratchSlotRefs.current,
          );

          if (
            !payload ||
            scratchIndex === null ||
            !onDiscardToScratch ||
            payload.source.kind === 'deck'
          ) {
            clearDrag();
            return;
          }

          const card = cardFromDragPayload(payload);
          if (!findLegalDiscardOnScratch(snapshot.legalMoves, card, scratchIndex)) {
            clearDrag();
            return;
          }

          onDiscardToScratch(payload.source, scratchIndex, card);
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
        scratchSlotRef={!bottomIsViewer ? scratchSlotRef : undefined}
        hideHands={privacyScreen}
      />
      <div className={styles.table} aria-label="Table piles">
        <div
          className={styles.playedPiles}
          onDragOver={canDrag ? handlePlayedPilesDragOver : undefined}
          onDrop={canDrag ? handlePlayedPilesDrop : undefined}
        >
          {snapshot.playedPiles.map((pile, index) => (
            <div
              key={`played-${index}`}
              ref={playedPileRef(index)}
              className={styles.playedPileSlot}
            >
              <Pile
                cards={pile}
                dropTarget={
                  canDrag
                    ? {
                        active: draggedCard !== null,
                        canAccept: Boolean(draggedCard && validPileMask[index]),
                        onDragOver: handlePlayedPilesDragOver,
                      }
                    : undefined
                }
              />
            </div>
          ))}
        </div>
        <div className={styles.deckArea}>
          <TablePile label="draw" pile={{ count: snapshot.drawCount }} />
        </div>
      </div>
      <PlayerRow
        row={snapshot.bottomPlayer}
        align="bottom"
        isViewer={bottomIsViewer}
        isCurrent={snapshot.bottomPlayer.seat === snapshot.currentPlayerSeat}
        drag={dragSession}
        scratchDrops={bottomIsViewer ? scratchDropsForViewer : undefined}
        scratchSlotRef={bottomIsViewer ? scratchSlotRef : undefined}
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
