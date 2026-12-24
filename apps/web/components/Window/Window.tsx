import type { ReactNode } from 'react';

import styles from './Window.module.css';

type WindowProps = {
  children: ReactNode;
  title?: string;
  variant?: 'dialog' | 'panel';
};

export function Window({ children, title, variant = 'dialog' }: WindowProps) {
  return (
    <section
      className={`${styles.window} ${variant === 'panel' ? styles.panel : styles.dialog}`}
      aria-label={title}
    >
      {title ? <header className={styles.title}>{title}</header> : null}
      <div className={styles.body}>{children}</div>
    </section>
  );
}
