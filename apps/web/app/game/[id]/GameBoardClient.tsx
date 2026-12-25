'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { BoardLayout } from '@/components/BoardLayout/BoardLayout';
import type { BoardSnapshot, UiMove } from '@/lib/uiTypes';

import { getView, playMove } from '../actions';

type GameBoardClientProps = {
  gameId: string;
  initialView: BoardSnapshot;
};

export function GameBoardClient({ gameId, initialView }: GameBoardClientProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState(initialView);
  const [showPassScreen, setShowPassScreen] = useState(false);

  const dismissPass = useCallback(async () => {
    const nextSeat = snapshot.currentPlayerSeat;
    setShowPassScreen(false);

    const view = await getView(gameId, nextSeat);
    setSnapshot(view);
  }, [gameId, snapshot.currentPlayerSeat]);

  const applyMove = useCallback(
    async (move: UiMove) => {
      const result = await playMove(gameId, snapshot.viewerSeat, move);
      if ('error' in result) {
        setSnapshot((current) => ({ ...current, dialogText: result.error }));
        return;
      }

      const next = result.view;
      setSnapshot(next);
      if (next.winnerSeat === null && move.kind === 'discard') {
        setShowPassScreen(true);
      }
    },
    [gameId, snapshot.viewerSeat],
  );

  const onMove = useCallback(
    (move: UiMove) => {
      void applyMove(move);
    },
    [applyMove],
  );

  const onPlayAgain = useCallback(() => {
    router.push('/game/new');
  }, [router]);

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
      onMove={onMove}
      onPlayAgain={onPlayAgain}
    />
  );
}
