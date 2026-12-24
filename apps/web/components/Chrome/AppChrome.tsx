'use client';

import { MusicToggle } from '@/components/Music/MusicToggle';
import { ThemeToggle } from '@/components/Theme/ThemeToggle';

import styles from './chromeStack.module.css';

export function AppChrome() {
  return (
    <div className={styles.stack}>
      <ThemeToggle />
      <MusicToggle />
    </div>
  );
}
