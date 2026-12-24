'use client';

import { useCallback, useEffect, useState } from 'react';

import { BoardLayout } from '@/components/BoardLayout/BoardLayout';
import { beginTurn, tryDiscardToScratch, tryPlayToPile, winnerSeat } from '@/lib/boardActions';
import type { CardSpendSource } from '@/lib/cardDrag';
import { demoBoardSnapshot } from '@/lib/fixtures/demoBoard';

export function DemoBoardClient() {
  const [snapshot, setSnapshot] = useState(demoBoardSnapshot);
  const [showPassScreen, setShowPassScreen] = useState(true);

  const dismissPass = useCallback(() => {
    setShowPassScreen(false);
    setSnapshot((current) => {
      const seated = { ...current, viewerSeat: current.currentPlayerSeat };
      return beginTurn(seated);
    });
  }, []);

  const showPass = useCallback(() => {
    setShowPassScreen(true);
  }, []);

  const onPlayToPile = useCallback((source: CardSpendSource, pileIndex: number) => {
    let accepted = false;
    setSnapshot((current) => {
      const next = tryPlayToPile(current, pileIndex, source);
      if (!next) {
        return current;
      }

      accepted = true;
      return next;
    });

    return accepted;
  }, []);

  const onDiscardToScratch = useCallback((source: CardSpendSource, scratchIndex: number) => {
    let accepted = false;
    let gameWon = false;
    setSnapshot((current) => {
      const next = tryDiscardToScratch(current, source, scratchIndex);
      if (!next) {
        return current;
      }

      accepted = true;
      gameWon = winnerSeat(next) !== null;
      return next;
    });

    if (accepted && !gameWon) {
      setShowPassScreen(true);
    }

    return accepted;
  }, []);

  const onPlayAgain = useCallback(() => {
    setSnapshot(demoBoardSnapshot);
    setShowPassScreen(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (showPassScreen) {
          dismissPass();
        } else {
          showPass();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissPass, showPass, showPassScreen]);

  return (
    <>
      <BoardLayout
        snapshot={snapshot}
        showPassScreen={showPassScreen}
        onPassContinue={dismissPass}
        interactive
        onPlayToPile={onPlayToPile}
        onDiscardToScratch={onDiscardToScratch}
        onPlayAgain={onPlayAgain}
      />
    </>
  );
}
