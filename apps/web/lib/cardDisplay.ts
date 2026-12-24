import type { UiCard, UiCardSign } from './uiTypes';

export function formatCardLabel(card: UiCard): string {
  const signWord = card.sign === 'pos' ? 'Positive' : 'Negative';
  return `${signWord} ${card.number}`;
}

export function signGlyph(sign: UiCardSign): string {
  return sign === 'pos' ? '+' : '−';
}

export function signShapeClass(sign: UiCardSign): string {
  return sign === 'pos' ? 'signSun' : 'signMoon';
}
