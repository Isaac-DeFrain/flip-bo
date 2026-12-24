'use client';

import { GAME_MUSIC_SRC } from '@/lib/music';
import { getMusicMutedSnapshot, setMusicMuted, subscribeMusicMuted } from '@/lib/musicStore';

let audio: HTMLAudioElement | null = null;
let unlockListenersAttached = false;
let shouldPlay = false;
let muteStoreSubscribed = false;
let playSession = 0;

export function getGameAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') {
    return null;
  }

  if (!audio) {
    audio = new Audio(GAME_MUSIC_SRC);
    audio.loop = true;
    audio.preload = 'auto';
  }

  return audio;
}

function ensureMuteStoreSubscription(): void {
  if (muteStoreSubscribed || typeof window === 'undefined') {
    return;
  }

  muteStoreSubscribed = true;
  subscribeMusicMuted(() => {
    applyPlaybackFromState();
  });
}

function attachGestureUnlock(): void {
  if (unlockListenersAttached || typeof window === 'undefined') {
    return;
  }

  unlockListenersAttached = true;

  const tryUnlock = () => {
    if (getMusicMutedSnapshot()) {
      return;
    }

    applyPlaybackFromState();
  };

  window.addEventListener('pointerdown', tryUnlock, { once: true, capture: true });
  window.addEventListener('keydown', tryUnlock, { once: true, capture: true });
}

/** Call from a click handler (e.g. title START) to begin the loop until muted. */
export function startGameMusicFromGesture(): void {
  if (getMusicMutedSnapshot()) {
    return;
  }

  syncGameMusicPlayback(true);
}

function beginPlayAttempt(el: HTMLAudioElement): void {
  const session = ++playSession;
  void el
    .play()
    .then(() => {
      if (session !== playSession || !shouldPlay || getMusicMutedSnapshot()) {
        el.pause();
      }
    })
    .catch(() => {
      if (session === playSession) {
        attachGestureUnlock();
      }
    });
}

function applyPlaybackFromState(): void {
  const el = getGameAudio();
  if (!el) {
    return;
  }

  const muted = getMusicMutedSnapshot();
  el.muted = muted;

  if (shouldPlay && !muted) {
    beginPlayAttempt(el);
  } else {
    playSession += 1;
    el.pause();
  }
}

export function syncGameMusicPlayback(active: boolean): void {
  ensureMuteStoreSubscription();
  shouldPlay = active;
  applyPlaybackFromState();
}

export function toggleGameMusicMuted(): void {
  ensureMuteStoreSubscription();
  setMusicMuted(!getMusicMutedSnapshot());
}
