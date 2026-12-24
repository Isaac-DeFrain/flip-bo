'use client';

import { useCallback, useEffect, useState } from 'react';

import { BoardLayout } from '@/components/BoardLayout/BoardLayout';
import { tryPlayToPile } from '@/lib/boardActions';
import { demoBoardSnapshot } from '@/lib/fixtures/demoBoard';

export function DemoBoardClient() {
  const [snapshot, setSnapshot] = useState(demoBoardSnapshot);
  const [showPassScreen, setShowPassScreen] = useState(true);

  const dismissPass = useCallback(() => {
    setShowPassScreen(false);
  }, []);

  const showPass = useCallback(() => {
    setShowPassScreen(true);
  }, []);

  const onPlayToPile = useCallback((handIndex: number, pileIndex: number) => {
    let accepted = false;
    setSnapshot((current) => {
      const next = tryPlayToPile(current, { handIndex, pileIndex });
      if (!next) {
        return current;
      }
      accepted = true;
      return next;
    });
    return accepted;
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
    <BoardLayout
      snapshot={snapshot}
      showPassScreen={showPassScreen}
      onPassContinue={dismissPass}
      interactive
      onPlayToPile={onPlayToPile}
    />
  );
}
