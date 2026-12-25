import { clampConfigField, type GameConfig, NUM_PLAYERS } from './gameConfig';

const STORAGE_KEY = 'flip-bo-game-config';

type StoredGameConfig = Partial<{
  maxCardNumber: number;
  maxPiles: number;
  maxHandSize: number;
  maxPlayerDeckSize: number;
}>;

function pickStored(raw: StoredGameConfig, defaults: GameConfig): GameConfig {
  return {
    maxCardNumber:
      raw.maxCardNumber !== undefined
        ? clampConfigField('maxCardNumber', raw.maxCardNumber)
        : defaults.maxCardNumber,
    maxPiles:
      raw.maxPiles !== undefined ? clampConfigField('maxPiles', raw.maxPiles) : defaults.maxPiles,
    maxHandSize:
      raw.maxHandSize !== undefined
        ? clampConfigField('maxHandSize', raw.maxHandSize)
        : defaults.maxHandSize,
    maxPlayerDeckSize:
      raw.maxPlayerDeckSize !== undefined
        ? clampConfigField('maxPlayerDeckSize', raw.maxPlayerDeckSize)
        : defaults.maxPlayerDeckSize,
  };
}

export function readStoredGameConfig(): StoredGameConfig | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    return parsed as StoredGameConfig;
  } catch {
    return null;
  }
}

/** Merge persisted values over engine defaults (client-only). */
export function loadGameConfig(engineDefaults: GameConfig): GameConfig {
  const stored = readStoredGameConfig();
  if (!stored) {
    return engineDefaults;
  }

  return pickStored(stored, engineDefaults);
}

export function persistGameConfig(config: GameConfig): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const payload: StoredGameConfig = {
      maxCardNumber: config.maxCardNumber,
      maxPiles: config.maxPiles,
      maxHandSize: config.maxHandSize,
      maxPlayerDeckSize: config.maxPlayerDeckSize,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function configToRulesFields(config: GameConfig): {
  maxCardNumber: number;
  maxPiles: number;
  maxHandSize: number;
  numPlayers: number;
  maxPlayerDeckSize: number;
} {
  return {
    maxCardNumber: config.maxCardNumber,
    maxPiles: config.maxPiles,
    maxHandSize: config.maxHandSize,
    numPlayers: NUM_PLAYERS,
    maxPlayerDeckSize: config.maxPlayerDeckSize,
  };
}
