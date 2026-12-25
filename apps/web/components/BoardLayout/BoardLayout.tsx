'use client';

import { useRef, type DragEvent } from 'react';

import { Card } from '@/components/Card/Card';
import { Hand } from '@/components/Hand/Hand';
import { PassScreen } from '@/components/PassScreen/PassScreen';
import { Pile } from '@/components/Pile/Pile';
import { SpendableCard } from '@/components/SpendableCard/SpendableCard';
import { WinScreen } from '@/components/WinScreen/WinScreen';
import {
  moveFromDrag,
  type CardDragHandlers,
  type CardDropTarget,
  type CardSpendSource,
} from '@/lib/cardDrag';
import { GAME_MAX_PILES } from '@/lib/gameConstants';
import { canInteractAsViewer, winnerSeat } from '@/lib/gameUi';
import { padScratchPiles } from '@/lib/scratchPiles';
import type { BoardSnapshot, PilePublic, PlayerRowState, UiCard, UiMove } from '@/lib/uiTypes';

import styles from './BoardLayout.module.css';

type BoardLayoutProps = {
  snapshot: BoardSnapshot;
  showPassScreen?: boolean;
  onPassContinue?: () => void;
  interactive?: boolean;
  onMove?: (move: UiMove) => void;
  onPlayAgain?: () => void;
};

type DropHandlers = {
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
};

type HeldCard = { card: UiCard; source: CardSpendSource };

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

function PlayerDeckStack({
  deck,
  drag,
}: {
  deck: PlayerRowState['playerDeck'];
  drag?: CardDragHandlers;
}) {
  const { top, count } = deck;

  return (
    <div className={styles.playerDeckArea} aria-label="Player deck">
      <div className={styles.playerDeckStack}>
        {count === 0 || !top ? (
          <div className={styles.emptyDeck} aria-label="Empty player deck" />
        ) : (
          <>
            <SpendableCard card={top} source={{ kind: 'deck' }} drag={drag} />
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
  isCurrent,
  hideHands,
  showHand,
  drag,
  scratchDrop,
}: {
  row: BoardSnapshot['topPlayer'];
  align: 'top' | 'bottom';
  isCurrent: boolean;
  hideHands: boolean;
  showHand: boolean;
  /** Set only for the viewer's row while they may move. */
  drag?: CardDragHandlers;
  scratchDrop?: (scratchIndex: number) => DropHandlers;
}) {
  const scratchPiles = padScratchPiles(row.scratchPiles);
  const hand =
    hideHands || row.hand.kind === 'hidden'
      ? {
          kind: 'hidden' as const,
          count: row.hand.kind === 'visible' ? row.hand.cards.length : row.hand.count,
        }
      : showHand
        ? row.hand
        : { kind: 'hidden' as const, count: row.hand.cards.length };

  return (
    <div
      className={`${styles.playerRow} ${align === 'top' ? styles.rowTop : styles.rowBottom}${isCurrent ? ` ${styles.playerRowActive}` : ''}`}
    >
      <div className={styles.playerIdentity}>
        <span className={styles.playerLabel}>P{row.seat}</span>
        <PlayerDeckStack deck={row.playerDeck} drag={drag} />
      </div>
      <div className={styles.scratchArea} aria-label="Scratch piles">
        <div className={styles.scratchStacks}>
          {Array.from({ length: GAME_MAX_PILES }, (_, scratchIndex) => {
            const scratchCards = scratchPiles[scratchIndex] ?? [];
            return (
              <div
                key={`scratch-${row.seat}-${scratchIndex}`}
                className={styles.scratchSlot}
                {...scratchDrop?.(scratchIndex)}
              >
                <Pile
                  compact
                  revealStack
                  cards={scratchCards}
                  spendableTop={
                    drag && scratchCards.length > 0
                      ? { source: { kind: 'scratch', pileIndex: scratchIndex }, drag }
                      : undefined
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles.handArea}>
        <Hand hand={hand} overlapTight drag={hand.kind === 'visible' ? drag : undefined} />
      </div>
    </div>
  );
}

export function BoardLayout({
  snapshot,
  showPassScreen = false,
  onPassContinue,
  interactive = false,
  onMove,
  onPlayAgain,
}: BoardLayoutProps) {
  const passPlayer = snapshot.currentPlayerSeat;
  const winner = winnerSeat(snapshot);
  const bottomIsViewer = snapshot.bottomPlayer.seat === snapshot.viewerSeat;
  const privacyScreen = showPassScreen || winner !== null;
  const canDrag = !privacyScreen && interactive && canInteractAsViewer(snapshot) && Boolean(onMove);

  /** The card being dragged; a ref so dragstart never re-renders (and cancels) the drag. */
  const heldRef = useRef<HeldCard | null>(null);

  const drag: CardDragHandlers | undefined = canDrag
    ? {
        onDragStart: (card, source) => {
          heldRef.current = { card, source };
        },
        onDragEnd: () => {
          heldRef.current = null;
        },
      }
    : undefined;

  /** Any release inside a pile's bounds is submitted; the server rejects illegal moves. */
  const dropHandlers = (target: CardDropTarget): DropHandlers => ({
    onDragOver: (event) => {
      if (heldRef.current) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }
    },
    onDrop: (event) => {
      event.preventDefault();
      const held = heldRef.current;
      heldRef.current = null;
      const move = held ? moveFromDrag(held.card, held.source, target) : null;
      if (move) {
        onMove?.(move);
      }
    },
  });

  const scratchDrop = canDrag
    ? (scratchIndex: number) => dropHandlers({ kind: 'scratch', scratchIndex })
    : undefined;

  return (
    <div className={styles.board}>
      <PlayerRow
        row={snapshot.topPlayer}
        align="top"
        isCurrent={snapshot.topPlayer.seat === snapshot.currentPlayerSeat}
        hideHands={privacyScreen}
        showHand={!bottomIsViewer}
        drag={!bottomIsViewer ? drag : undefined}
        scratchDrop={!bottomIsViewer ? scratchDrop : undefined}
      />
      <div className={styles.table} aria-label="Table piles">
        <div className={styles.playedPiles}>
          {snapshot.playedPiles.map((pile, pileIndex) => (
            <div
              key={`played-${pileIndex}`}
              className={styles.playedPileSlot}
              {...(canDrag ? dropHandlers({ kind: 'pile', pileIndex }) : {})}
            >
              <Pile cards={pile} />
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
        isCurrent={snapshot.bottomPlayer.seat === snapshot.currentPlayerSeat}
        hideHands={privacyScreen}
        showHand={bottomIsViewer}
        drag={bottomIsViewer ? drag : undefined}
        scratchDrop={bottomIsViewer ? scratchDrop : undefined}
      />
      {winner !== null && onPlayAgain ? (
        <WinScreen playerNumber={winner} onPlayAgain={onPlayAgain} />
      ) : showPassScreen && onPassContinue ? (
        <PassScreen playerNumber={passPlayer} onContinue={onPassContinue} />
      ) : null}
    </div>
  );
}
