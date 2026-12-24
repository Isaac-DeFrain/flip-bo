import { randomBelow } from './rng';
import type { UiCard } from './uiTypes';

/** Fisher–Yates shuffle using the demo LCG (matches engine reshuffle intent). */
export function shuffleCards(
  cards: UiCard[],
  rngSeed: number,
): { cards: UiCard[]; rngSeed: number } {
  const out = cards.slice();
  let seed = rngSeed;
  for (let i = out.length - 1; i > 0; i--) {
    const [slot, seedAfter] = randomBelow(seed, i + 1);
    seed = seedAfter;

    const tmp = out[i]!;
    out[i] = out[slot]!;
    out[slot] = tmp;
  }

  return { cards: out, rngSeed: seed };
}

/** Mirrors `Game.drawToMaxHand` / `State.topUpHand`. */
export function drawToMaxHand(
  hand: UiCard[],
  drawPile: UiCard[],
  discard: UiCard[],
  rngSeed: number,
  maxHandSize: number,
): { hand: UiCard[]; drawPile: UiCard[]; discard: UiCard[]; rngSeed: number } {
  if (hand.length >= maxHandSize) {
    return { hand, drawPile, discard, rngSeed };
  }

  if (drawPile.length > 0) {
    const [card, ...rest] = drawPile;
    return drawToMaxHand([card, ...hand], rest, discard, rngSeed, maxHandSize);
  }

  if (discard.length === 0) {
    return { hand, drawPile, discard, rngSeed };
  }

  const shuffled = shuffleCards(discard, rngSeed);
  return drawToMaxHand(hand, shuffled.cards, [], shuffled.rngSeed, maxHandSize);
}
