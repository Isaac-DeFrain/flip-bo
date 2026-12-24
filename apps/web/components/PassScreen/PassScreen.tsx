'use client';

import { Window } from '@/components/Window/Window';

import styles from './PassScreen.module.css';

type PassScreenProps = {
  playerNumber: number;
  onContinue: () => void;
};

export function PassScreen({ playerNumber, onContinue }: PassScreenProps) {
  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="pass-title">
      <Window variant="panel">
        <p id="pass-title" className={styles.message}>
          Pass to Player {playerNumber}
        </p>
        <p className={styles.hint}>Press Start</p>
        <button type="button" className={styles.startButton} onClick={onContinue}>
          Start
        </button>
      </Window>
    </div>
  );
}
