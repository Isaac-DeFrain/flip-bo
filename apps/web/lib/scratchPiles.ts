import { cardsEqual } from './cardEqual';
import { GAME_MAX_PILES } from './gameConstants';
import type { UiCard } from './uiTypes';

export type ScratchStackRun = {
  card: UiCard;
  count: number;
};

/** Bottom-to-top runs of consecutive identical cards (scratch pile display). */
export function scratchStackRuns(cards: UiCard[]): ScratchStackRun[] {
  const runs: ScratchStackRun[] = [];
  for (const card of cards) {
    const last = runs[runs.length - 1];
    if (last && cardsEqual(last.card, card)) {
      last.count += 1;
    } else {
      runs.push({ card, count: 1 });
    }
  }
  return runs;
}

export function padScratchPiles(piles: UiCard[][]): UiCard[][] {
  const out = piles.slice(0, GAME_MAX_PILES);
  while (out.length < GAME_MAX_PILES) {
    out.push([]);
  }

  return out;
}

export function clampScratchSlotCount(slotCount: number, piles: UiCard[][]): number {
  const padded = padScratchPiles(piles);
  const lastWithCards = padded.findLastIndex((pile) => pile.length > 0);
  const minimum = lastWithCards >= 0 ? lastWithCards + 1 : 1;
  return Math.min(GAME_MAX_PILES, Math.max(minimum, slotCount));
}
