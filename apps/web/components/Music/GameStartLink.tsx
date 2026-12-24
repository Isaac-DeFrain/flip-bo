'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { startGameMusicFromGesture } from '@/lib/gameAudio';

type GameStartLinkProps = {
  href: string;
  className?: string;
  children: ReactNode;
};

export function GameStartLink({ href, className, children }: GameStartLinkProps) {
  return (
    <Link href={href} className={className} onClick={startGameMusicFromGesture}>
      {children}
    </Link>
  );
}
