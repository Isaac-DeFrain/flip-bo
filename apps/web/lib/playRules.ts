import type { UiCard } from './uiTypes';

/** List head is the face-up top (matches Lean / `Pile`). */
export function pileTop(pile: UiCard[]): UiCard | undefined {
  return pile[0];
}

/** Table pile rules (mirrors `Game.validPlayOnPile`). */
export function validPlayOnPile(pile: UiCard[], card: UiCard): boolean {
  const top = pileTop(pile);
  if (!top) {
    return card.number === 1;
  }

  const sameSign = card.sign === top.sign;
  const oppositeSign = card.sign !== top.sign;
  return (
    (sameSign && card.number === top.number + 1) || (oppositeSign && card.number === top.number)
  );
}

export function cardsEqual(a: UiCard, b: UiCard): boolean {
  return a.sign === b.sign && a.number === b.number;
}
