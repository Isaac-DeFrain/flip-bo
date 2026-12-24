import { GameStartLink } from '@/components/Music/GameStartLink';
import { Stage } from '@/components/Stage/Stage';

import styles from './page.module.css';

export default function Home() {
  return (
    <Stage>
      <main className={styles.titleScreen}>
        <h1 className={styles.gameTitle}>flip-bo</h1>
        <GameStartLink href="/game/demo" className={styles.start}>
          START
        </GameStartLink>
      </main>
    </Stage>
  );
}
