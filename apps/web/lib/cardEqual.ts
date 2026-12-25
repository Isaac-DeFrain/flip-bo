import type { UiCard } from './uiTypes';

export function cardsEqual(a: UiCard, b: UiCard): boolean {
  return a.sign === b.sign && a.number === b.number;
}
