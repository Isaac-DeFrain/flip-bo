'use client';

import type { ReactNode } from 'react';

import { startGame } from '@/app/game/actions';
import { startGameMusicFromGesture } from '@/lib/gameAudio';

type StartGameFormProps = {
  className?: string;
  children: ReactNode;
};

export function StartGameForm({ className, children }: StartGameFormProps) {
  return (
    <form action={startGame}>
      <button type="submit" className={className} onClick={startGameMusicFromGesture}>
        {children}
      </button>
    </form>
  );
}
