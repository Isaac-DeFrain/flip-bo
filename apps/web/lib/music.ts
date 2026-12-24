export const GAME_MUSIC_SRC = '/chill_70bpm_loop.wav';

const STORAGE_KEY = 'flip-bo-music-muted';

export function readMusicMuted(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistMusicMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore quota / private mode */
  }
}
