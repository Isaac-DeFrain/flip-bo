/** Pass-and-play seat holding the device when the game loads (1-based). */
export type ViewerSeat = 1 | 2;

export const NUM_PLAYERS = 2 as const;

export type GameConfig = {
  maxCardNumber: number;
  maxPiles: number;
  maxHandSize: number;
  maxPlayerDeckSize: number;
};

export type ConfigRowId = keyof GameConfig | 'numPlayers' | 'scratchPiles';

export type ConfigRow = {
  id: ConfigRowId;
  label: string;
  adjustable: boolean;
};

export const CONFIG_ROWS: ConfigRow[] = [
  { id: 'maxCardNumber', label: 'Max card #', adjustable: true },
  { id: 'maxPiles', label: 'Table piles', adjustable: true },
  { id: 'scratchPiles', label: 'Scratch piles', adjustable: false },
  { id: 'maxHandSize', label: 'Hand size', adjustable: true },
  { id: 'maxPlayerDeckSize', label: 'Deck size', adjustable: true },
  { id: 'numPlayers', label: 'Players', adjustable: false },
];

export function isConfigRowAdjustable(row: ConfigRow): boolean {
  return row.adjustable;
}

export const CONFIG_LIMITS: Record<keyof GameConfig, { min: number; max: number; step: number }> = {
  maxCardNumber: { min: 2, max: 12, step: 1 },
  maxPiles: { min: 1, max: 4, step: 1 },
  maxHandSize: { min: 1, max: 10, step: 1 },
  maxPlayerDeckSize: { min: 1, max: 50, step: 1 },
};

export function clampConfigField(key: keyof GameConfig, value: number): number {
  const { min, max } = CONFIG_LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function formatConfigValue(id: ConfigRowId, config: GameConfig): string {
  if (id === 'numPlayers') {
    return String(NUM_PLAYERS);
  }

  if (id === 'scratchPiles') {
    return String(config.maxPiles);
  }

  return String(config[id]);
}

/** First field that is not an integer within `CONFIG_LIMITS`, or `null` when all are valid. */
export function invalidConfigField(config: GameConfig): keyof GameConfig | null {
  const keys = Object.keys(CONFIG_LIMITS) as (keyof GameConfig)[];
  return (
    keys.find((key) => {
      const value = config[key];
      return !Number.isInteger(value) || clampConfigField(key, value) !== value;
    }) ?? null
  );
}
