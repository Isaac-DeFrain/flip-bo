import type { UiCard } from './uiTypes';

export const CARD_DRAG_MIME = 'application/x-flip-bo-card';

export type CardDragPayload = {
  sign: UiCard['sign'];
  number: number;
  handIndex: number;
};

export function encodeCardDrag(payload: CardDragPayload): string {
  return JSON.stringify(payload);
}

export function decodeCardDrag(raw: string): CardDragPayload | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'handIndex' in parsed &&
      'number' in parsed &&
      'sign' in parsed &&
      typeof (parsed as CardDragPayload).handIndex === 'number' &&
      typeof (parsed as CardDragPayload).number === 'number' &&
      ((parsed as CardDragPayload).sign === 'pos' || (parsed as CardDragPayload).sign === 'neg')
    ) {
      return parsed as CardDragPayload;
    }
  } catch {
    return null;
  }
  return null;
}
