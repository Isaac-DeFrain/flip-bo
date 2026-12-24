'use client';

import { persistMusicMuted, readMusicMuted } from '@/lib/music';

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function getMusicMutedSnapshot(): boolean {
  return readMusicMuted();
}

export function subscribeMusicMuted(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setMusicMuted(muted: boolean): void {
  persistMusicMuted(muted);
  emit();
}

export function toggleMusicMuted(): void {
  setMusicMuted(!getMusicMutedSnapshot());
}
