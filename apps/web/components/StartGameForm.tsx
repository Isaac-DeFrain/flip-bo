'use client';

import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

import { startGameMusicFromGesture } from '@/lib/gameAudio';

type StartGameFormProps = {
  className?: string;
  children: ReactNode;
};

export function StartGameForm({ className, children }: StartGameFormProps) {
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) {
        return;
      }

      const active = document.activeElement;
      if (
        active instanceof HTMLButtonElement ||
        active instanceof HTMLAnchorElement ||
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement
      ) {
        return;
      }

      event.preventDefault();
      startGameMusicFromGesture();
      router.push('/game/new');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  return (
    <Link href="/game/new" className={className} onClick={startGameMusicFromGesture}>
      {children}
    </Link>
  );
}
