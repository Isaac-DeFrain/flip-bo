'use client';

import { Window } from '@/components/Window/Window';

import styles from './WinScreen.module.css';

type WinScreenProps = {
  playerNumber: number;
  onPlayAgain: () => void;
};

export function WinScreen({ playerNumber, onPlayAgain }: WinScreenProps) {
  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="win-title">
      <Window variant="panel">
        <p id="win-title" className={styles.message}>
          Player {playerNumber} wins!
        </p>
        <button type="button" className={styles.playAgainButton} onClick={onPlayAgain}>
          Play again
        </button>
      </Window>
    </div>
  );
}
