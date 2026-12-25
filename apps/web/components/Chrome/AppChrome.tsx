'use client';

import { MusicToggle } from '@/components/Music/MusicToggle';

import styles from './chromeStack.module.css';

export function AppChrome() {
  return (
    <div className={styles.stack}>
      <MusicToggle />
    </div>
  );
}
