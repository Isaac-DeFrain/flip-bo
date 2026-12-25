'use client';

import { useActionState, useCallback, useEffect, useRef, useState } from 'react';

import { startGameWithConfigAction, type StartGameActionState } from '@/app/game/actions';
import { Window } from '@/components/Window/Window';
import {
  clampConfigField,
  CONFIG_LIMITS,
  CONFIG_ROWS,
  formatConfigValue,
  isConfigRowAdjustable,
  type ConfigRowId,
  type GameConfig,
} from '@/lib/gameConfig';
import { loadGameConfig, persistGameConfig } from '@/lib/gameConfigStorage';
import { startGameMusicFromGesture } from '@/lib/gameAudio';

import styles from './GameConfigMenu.module.css';

type GameConfigMenuProps = {
  engineDefaults: GameConfig;
};

const LAUNCH_ROW_INDEX = CONFIG_ROWS.length;

function rowFieldId(index: number): ConfigRowId | null {
  if (index < 0 || index >= CONFIG_ROWS.length) {
    return null;
  }

  return CONFIG_ROWS[index]?.id ?? null;
}

export function GameConfigMenu({ engineDefaults }: GameConfigMenuProps) {
  const [config, setConfig] = useState<GameConfig>(engineDefaults);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const [actionState, formAction, pending] = useActionState<StartGameActionState, FormData>(
    startGameWithConfigAction,
    {},
  );

  useEffect(() => {
    // Client-only: merge engine defaults with saved local preferences.
    setConfig(loadGameConfig(engineDefaults));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable on the server
  }, [engineDefaults]);

  const updateConfig = useCallback((next: GameConfig) => {
    setConfig(next);
    persistGameConfig(next);
  }, []);

  const adjustField = useCallback(
    (delta: number) => {
      const row = CONFIG_ROWS[selectedIndex];
      if (!row || !isConfigRowAdjustable(row)) {
        return;
      }

      let fieldId = rowFieldId(selectedIndex);
      if (!fieldId || fieldId === 'numPlayers') {
        return;
      }

      fieldId = fieldId as keyof GameConfig;
      const limits = CONFIG_LIMITS[fieldId];
      const current = config[fieldId];
      const next = clampConfigField(fieldId, current + delta * limits.step);

      if (next === current) {
        return;
      }
      updateConfig({ ...config, [fieldId]: next });
    },
    [config, selectedIndex, updateConfig],
  );

  const launch = useCallback(() => {
    startGameMusicFromGesture();
    persistGameConfig(config);
    formRef.current?.requestSubmit();
  }, [config]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(0, index - 1));
        return;
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(LAUNCH_ROW_INDEX, index + 1));
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        adjustField(-1);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        adjustField(1);
        return;
      }

      if (event.key === 'Enter') {
        if (event.repeat || pending) {
          return;
        }

        const active = document.activeElement;
        if (
          active instanceof HTMLButtonElement ||
          active instanceof HTMLAnchorElement ||
          active instanceof HTMLInputElement
        ) {
          return;
        }

        event.preventDefault();
        launch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adjustField, launch, pending, selectedIndex]);

  return (
    <main className={styles.screen}>
      <h1 className={styles.title}>Game setup</h1>
      <div className={styles.menu}>
        <Window variant="panel">
          <form
            ref={formRef}
            action={formAction}
            onSubmit={() => {
              persistGameConfig(config);
            }}
          >
            <input type="hidden" name="maxCardNumber" value={config.maxCardNumber} />
            <input type="hidden" name="maxPiles" value={config.maxPiles} />
            <input type="hidden" name="maxHandSize" value={config.maxHandSize} />
            <input type="hidden" name="maxPlayerDeckSize" value={config.maxPlayerDeckSize} />
            {actionState.error ? (
              <p className={styles.error} role="alert">
                {actionState.error}
              </p>
            ) : null}
            <ul className={styles.rows} role="listbox" aria-label="Game parameters">
              {CONFIG_ROWS.map((row, index) => {
                const adjustable = isConfigRowAdjustable(row);
                const rowClass = [
                  styles.row,
                  selectedIndex === index ? styles.rowSelected : '',
                  !adjustable ? styles.rowLocked : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <li
                    key={row.id}
                    className={rowClass}
                    role="option"
                    aria-selected={selectedIndex === index}
                    aria-disabled={!adjustable}
                  >
                    <span className={styles.label}>{row.label}</span>
                    <span className={styles.value}>{formatConfigValue(row.id, config)}</span>
                  </li>
                );
              })}
            </ul>
            <p className={styles.hint}>↑↓ move · ←→ adjust</p>
            <button
              type="submit"
              className={`${styles.launch}${selectedIndex === LAUNCH_ROW_INDEX ? ` ${styles.launchSelected}` : ''}`}
              disabled={pending}
              onClick={startGameMusicFromGesture}
            >
              {pending ? 'Starting…' : 'Play'}
            </button>
          </form>
        </Window>
      </div>
    </main>
  );
}
