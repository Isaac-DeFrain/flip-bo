'use client';

import { useCallback, useMemo, useState, type DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { Hand } from '@/components/Hand/Hand';
import { PassScreen } from '@/components/PassScreen/PassScreen';
import { Pile } from '@/components/Pile/Pile';
import { Window } from '@/components/Window/Window';
import { canInteractAsViewer } from '@/lib/boardActions';
import { CARD_DRAG_MIME, decodeCardDrag } from '@/lib/cardDrag';
import { validPlayOnPile } from '@/lib/playRules';
import type { BoardSnapshot, PilePublic, UiCard } from '@/lib/uiTypes';

import styles from './BoardLayout.module.css';

type BoardLayoutProps = {
  snapshot: BoardSnapshot;
  showPassScreen?: boolean;
  onPassContinue?: () => void;
  interactive?: boolean;
  onPlayToPile?: (handIndex: number, pileIndex: number) => boolean;
};

function scratchCards(piles: UiCard[][]): UiCard[] {
  const top = piles.find((pile) => pile.length > 0);
  return top ?? [];
}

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
      <span className={styles.stackLabel}>{label}</span>
      <Card variant="back" />
      <span className={styles.stackCount}>{pile.count}</span>
    </div>
  );
}

function PlayerRow({
  row,
  align,
  isViewer,
  dragHand,
}: {
  row: BoardSnapshot['topPlayer'];
  align: 'top' | 'bottom';
  isViewer: boolean;
  dragHand?: {
    draggingIndex: number | null;
    onCardDragStart: (card: UiCard, handIndex: number) => void;
    onCardDragEnd: () => void;
  };
}) {
  const scratch = scratchCards(row.scratchPiles);
  const hand =
    row.hand.kind === 'hidden'
      ? row.hand
      : isViewer
        ? row.hand
        : { kind: 'hidden' as const, count: row.hand.cards.length };

  const handDraggable = Boolean(dragHand && isViewer && hand.kind === 'visible');

  return (
    <div className={`${styles.playerRow} ${align === 'top' ? styles.rowTop : styles.rowBottom}`}>
      <span className={styles.playerLabel}>P{row.seat}</span>
      <div className={styles.handArea}>
        <span className={styles.handCaption}>hand</span>
        <Hand
          hand={hand}
          draggableCards={handDraggable}
          draggingIndex={handDraggable ? (dragHand?.draggingIndex ?? null) : null}
          onCardDragStart={dragHand?.onCardDragStart}
          onCardDragEnd={dragHand?.onCardDragEnd}
        />
      </div>
      <div className={styles.scratchArea}>
        <span className={styles.handCaption}>scratch</span>
        <Pile cards={scratch} />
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
}: BoardLayoutProps) {
  const passPlayer = snapshot.currentPlayerSeat;
  const bottomIsViewer = snapshot.bottomPlayer.seat === snapshot.viewerSeat;

  const [draggedCard, setDraggedCard] = useState<UiCard | null>(null);
  const [draggingHandIndex, setDraggingHandIndex] = useState<number | null>(null);
  const [dragOverPile, setDragOverPile] = useState<number | null>(null);

  const canDrag = interactive && canInteractAsViewer(snapshot) && Boolean(onPlayToPile);

  const validPileMask = useMemo(() => {
    if (!draggedCard) {
      return [];
    }
    return snapshot.playedPiles.map((pile) => validPlayOnPile(pile, draggedCard));
  }, [draggedCard, snapshot.playedPiles]);

  const clearDrag = useCallback(() => {
    setDraggedCard(null);
    setDraggingHandIndex(null);
    setDragOverPile(null);
  }, []);

  const onCardDragStart = useCallback((card: UiCard, handIndex: number) => {
    setDraggedCard(card);
    setDraggingHandIndex(handIndex);
  }, []);

  const dragHand = canDrag
    ? {
        draggingIndex: draggingHandIndex,
        onCardDragStart,
        onCardDragEnd: clearDrag,
      }
    : undefined;

  const handlePileDragOver = useCallback(
    (pileIndex: number) => (event: DragEvent<HTMLDivElement>) => {
      if (!draggedCard) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = validPileMask[pileIndex] ? 'move' : 'none';
      setDragOverPile(pileIndex);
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
      event.preventDefault();
      setDragOverPile(null);

      const raw = event.dataTransfer.getData(CARD_DRAG_MIME);
      const payload = decodeCardDrag(raw);
      if (!payload || !onPlayToPile) {
        clearDrag();
        return;
      }

      if (!validPileMask[pileIndex]) {
        clearDrag();
        return;
      }

      onPlayToPile(payload.handIndex, pileIndex);
      clearDrag();
    },
    [clearDrag, onPlayToPile, validPileMask],
  );

  return (
    <div className={styles.board}>
      <PlayerRow
        row={snapshot.topPlayer}
        align="top"
        isViewer={!bottomIsViewer}
        dragHand={dragHand}
      />
      <div className={styles.table} aria-label="Table piles">
        <div className={styles.playedPiles}>
          {snapshot.playedPiles.map((pile, index) => (
            <Pile
              key={`played-${index}`}
              cards={pile}
              label={`pile ${index + 1}`}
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
          <TablePile label="deck" pile={snapshot.deck} />
          <TablePile label="disc." pile={snapshot.discard} />
        </div>
      </div>
      <PlayerRow
        row={snapshot.bottomPlayer}
        align="bottom"
        isViewer={bottomIsViewer}
        dragHand={dragHand}
      />
      <footer className={styles.dialog}>
        <Window variant="dialog">
          <p className={styles.dialogText}>&gt; {snapshot.dialogText}</p>
        </Window>
      </footer>
      {showPassScreen && onPassContinue ? (
        <PassScreen playerNumber={passPlayer} onContinue={onPassContinue} />
      ) : null}
    </div>
  );
}
