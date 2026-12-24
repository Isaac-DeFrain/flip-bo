export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'flip-bo-theme';

export function isTheme(value: string | null | undefined): value is Theme {
  return value === 'dark' || value === 'light';
}

export function systemTheme(): Theme {
  if (typeof window === 'undefined') {
    return 'dark';
  }

  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function readStoredTheme(): Theme | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function resolveTheme(): Theme {
  return readStoredTheme() ?? systemTheme();
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') {
    return;
  }

  document.documentElement.dataset.theme = theme;
}

export function persistTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore quota / private mode
  }
}

export const themeInitScript = `
  (function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};
  var t=localStorage.getItem(k);
  if(t!=="light"&&t!=="dark"){
    t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"
  }
  document.documentElement.dataset.theme=t}catch(e){}})();`;
