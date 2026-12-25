'use client';

import { applyTheme, persistTheme, readStoredTheme, resolveTheme, type Theme } from '@/lib/theme';

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function getThemeSnapshot(): Theme {
  if (typeof document === 'undefined') {
    return 'dark';
  }

  const fromDom = document.documentElement.dataset.theme;
  if (fromDom === 'light') {
    return 'light';
  }

  if (fromDom === 'dark') {
    return 'dark';
  }

  return resolveTheme();
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === 'undefined') {
    return () => listeners.delete(listener);
  }

  const media = window.matchMedia('(prefers-color-scheme: light)');
  const onMedia = () => {
    if (readStoredTheme() !== null) {
      return;
    }

    applyTheme(media.matches ? 'light' : 'dark');
    emit();
  };

  media.addEventListener('change', onMedia);

  return () => {
    listeners.delete(listener);
    media.removeEventListener('change', onMedia);
  };
}

export function setTheme(theme: Theme): void {
  applyTheme(theme);
  persistTheme(theme);
  emit();
}

export function toggleTheme(): void {
  setTheme(getThemeSnapshot() === 'dark' ? 'light' : 'dark');
}
