import { StartGameForm } from '@/components/StartGameForm';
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
        <StartGameForm className={styles.start}>START</StartGameForm>
      </main>
    </Stage>
  );
}
