'use client';

import chrome from '@/components/Chrome/chromeStack.module.css';

import { useTheme } from './ThemeProvider';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      className={chrome.toggle}
      onClick={toggleTheme}
      aria-label={`Switch to ${theme} mode`}
    >
      {theme}
    </button>
  );
}
