'use client';

import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';

import { stageScaleForViewport } from '@/lib/stageScale';

import styles from './Stage.module.css';

type StageProps = {
  children: ReactNode;
};

function measureStageScale(): number {
  const viewport = window.visualViewport;
  const width = viewport?.width ?? window.innerWidth;
  const height = viewport?.height ?? window.innerHeight;
  return stageScaleForViewport(width, height);
}

export function Stage({ children }: StageProps) {
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const update = () => {
      setScale(measureStageScale());
    };

    update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);

    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, []);

  const viewportStyle = {
    '--stage-scale': scale,
  } as CSSProperties;

  return (
    <div className={styles.viewport} style={viewportStyle}>
      <div className={styles.scaled}>
        <div className={styles.stage} data-testid="game-stage">
          {children}
        </div>
      </div>
    </div>
  );
}
