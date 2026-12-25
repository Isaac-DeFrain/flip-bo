import { cardsEqual } from './cardEqual';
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
