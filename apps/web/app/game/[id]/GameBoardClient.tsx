'use client';

import { useCallback, useEffect, useState } from 'react';

import { BoardLayout } from '@/components/BoardLayout/BoardLayout';
import type { CardSpendSource } from '@/lib/cardDrag';
import type { BoardSnapshot, UiCard, UiMove } from '@/lib/uiTypes';

import { getView, playMove, startGame } from '../actions';

type GameBoardClientProps = {
  gameId: string;
  initialView: BoardSnapshot;
};

function moveFromDrag(
  card: UiCard,
  source: CardSpendSource,
  target: { kind: 'pile'; pileIndex: number } | { kind: 'scratch'; scratchIndex: number },
): UiMove | null {
  if (target.kind === 'pile') {
    return { kind: 'playCard', pileIndex: target.pileIndex, card };
  }

  if (source.kind === 'deck') {
    return null;
  }

  return { kind: 'discard', scratchIndex: target.scratchIndex, card };
}

export function GameBoardClient({ gameId, initialView }: GameBoardClientProps) {
  const [snapshot, setSnapshot] = useState(initialView);
  const [showPassScreen, setShowPassScreen] = useState(false);

  const dismissPass = useCallback(async () => {
    const nextSeat = snapshot.currentPlayerSeat;
    setShowPassScreen(false);

    const view = await getView(gameId, nextSeat);
    setSnapshot(view);
  }, [gameId, snapshot.currentPlayerSeat]);

  const applyResult = useCallback(
    async (candidate: UiMove | null) => {
      if (!candidate) {
        return false;
      }

      const result = await playMove(gameId, snapshot.viewerSeat, candidate);
      if ('error' in result) {
        setSnapshot((current) => ({ ...current, dialogText: result.error }));
        return false;
      }

      const next = result.view;
      setSnapshot(next);
      if (next.winnerSeat === null && candidate.kind === 'discard') {
        setShowPassScreen(true);
      }

      return true;
    },
    [gameId, snapshot.viewerSeat],
  );

  const onPlayToPile = useCallback(
    (source: CardSpendSource, pileIndex: number, card: UiCard) => {
      void applyResult(moveFromDrag(card, source, { kind: 'pile', pileIndex }));
    },
    [applyResult],
  );

  const onDiscardToScratch = useCallback(
    (source: CardSpendSource, scratchIndex: number, card: UiCard) => {
      void applyResult(moveFromDrag(card, source, { kind: 'scratch', scratchIndex }));
    },
    [applyResult],
  );

  const onPlayAgain = useCallback(() => {
    void startGame();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (showPassScreen) {
          void dismissPass();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissPass, showPassScreen]);

  return (
    <BoardLayout
      snapshot={snapshot}
      showPassScreen={showPassScreen}
      onPassContinue={() => {
        void dismissPass();
      }}
      interactive
      onPlayToPile={onPlayToPile}
      onDiscardToScratch={onDiscardToScratch}
      onPlayAgain={onPlayAgain}
    />
  );
}
