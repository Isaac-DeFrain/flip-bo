import Link from 'next/link';

import { Stage } from '@/components/Stage/Stage';

import styles from './page.module.css';

export default function Home() {
  return (
    <Stage>
      <main className={styles.titleScreen}>
        <h1 className={styles.gameTitle}>flip-bo</h1>
        <Link href="/game/demo" className={styles.start}>
          START
        </Link>
      </main>
    </Stage>
  );
}
