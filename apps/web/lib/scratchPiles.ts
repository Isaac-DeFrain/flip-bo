import { DEMO_MAX_PILES } from './demoRules';
import type { UiCard } from './uiTypes';

export function padScratchPiles(piles: UiCard[][]): UiCard[][] {
  const out = piles.slice(0, DEMO_MAX_PILES);
  while (out.length < DEMO_MAX_PILES) {
    out.push([]);
  }
  return out;
}

export function clampScratchSlotCount(slotCount: number, piles: UiCard[][]): number {
  const padded = padScratchPiles(piles);
  const lastWithCards = padded.findLastIndex((pile) => pile.length > 0);
  const minimum = lastWithCards >= 0 ? lastWithCards + 1 : 1;
  return Math.min(DEMO_MAX_PILES, Math.max(minimum, slotCount));
}
