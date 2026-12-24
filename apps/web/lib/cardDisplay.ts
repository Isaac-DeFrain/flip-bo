import type { UiCard } from './uiTypes';

export function formatCardLabel(card: UiCard): string {
  const signWord = card.sign === 'pos' ? 'Positive' : 'Negative';
  return `${signWord} ${card.number}`;
}
