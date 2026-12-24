'use client';

import chrome from '@/components/Chrome/chromeStack.module.css';

import { useTheme } from './ThemeProvider';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextLabel = theme === 'dark' ? 'LIGHT' : 'DARK';

  return (
    <button
      type="button"
      className={chrome.toggle}
      onClick={toggleTheme}
      aria-label={`Switch to ${nextLabel.toLowerCase()} mode`}
    >
      {nextLabel}
    </button>
  );
}
