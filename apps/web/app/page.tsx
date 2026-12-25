import { GameStartLink } from '@/components/Music/GameStartLink';
import { Stage } from '@/components/Stage/Stage';

import styles from './page.module.css';

const TITLE = 'flip-bo';

export default function Home() {
  return (
    <Stage>
      <main className={styles.titleScreen}>
        <h1 className={styles.gameTitle} aria-label={TITLE}>
          {TITLE.split('').map((letter, index) => (
            <span
              className={`${styles.titleLetter}${letter === 'l' ? `${styles.titleLetterL}` : ''}`}
              key={index}
            >
              {letter}
            </span>
          ))}
        </h1>
        <GameStartLink href="/game/demo" className={styles.start}>
          START
        </GameStartLink>
      </main>
    </Stage>
  );
}
