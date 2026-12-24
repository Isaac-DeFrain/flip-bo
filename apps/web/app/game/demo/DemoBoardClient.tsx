'use client';

import { useCallback, useEffect, useState } from 'react';

import { BoardLayout } from '@/components/BoardLayout/BoardLayout';
import { demoBoardSnapshot } from '@/lib/fixtures/demoBoard';

export function DemoBoardClient() {
  const [showPassScreen, setShowPassScreen] = useState(true);

  const dismissPass = useCallback(() => {
    setShowPassScreen(false);
  }, []);

  const showPass = useCallback(() => {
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
    <BoardLayout
      snapshot={demoBoardSnapshot}
      showPassScreen={showPassScreen}
      onPassContinue={dismissPass}
    />
  );
}
