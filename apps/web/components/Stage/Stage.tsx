import type { ReactNode } from 'react';

import styles from './Stage.module.css';

type StageProps = {
  children: ReactNode;
};

export function Stage({ children }: StageProps) {
  return (
    <div className={styles.viewport}>
      <div className={styles.scaled}>
        <div className={styles.stage} data-testid="game-stage">
          {children}
        </div>
      </div>
    </div>
  );
}
