'use client';

import { useTheme } from './ThemeProvider';

import styles from './ThemeToggle.module.css';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextLabel = theme === 'dark' ? 'LIGHT' : 'DARK';

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={toggleTheme}
      aria-label={`Switch to ${nextLabel.toLowerCase()} mode`}
    >
      {nextLabel}
    </button>
  );
}
