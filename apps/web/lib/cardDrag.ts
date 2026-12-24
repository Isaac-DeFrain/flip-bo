import type { UiCard } from './uiTypes';

export const CARD_DRAG_MIME = 'application/x-flip-bo-card';

export type CardSpendSource =
  { kind: 'hand'; index: number } | { kind: 'deck' } | { kind: 'scratch'; pileIndex: number };

export type CardDragPayload = {
  sign: UiCard['sign'];
  number: number;
  source: CardSpendSource;
};

export function encodeCardDrag(payload: CardDragPayload): string {
  return JSON.stringify(payload);
}

export function cardFromDragPayload(payload: CardDragPayload) {
  return { sign: payload.sign, number: payload.number };
}

function isSpendSource(value: unknown): value is CardSpendSource {
  if (typeof value !== 'object' || value === null || !('kind' in value)) {
    return false;
  }
  const kind = (value as CardSpendSource).kind;
  if (kind === 'deck') {
    return true;
  }
  if (kind === 'hand') {
    return 'index' in value && typeof (value as { index: number }).index === 'number';
  }
  if (kind === 'scratch') {
    return 'pileIndex' in value && typeof (value as { pileIndex: number }).pileIndex === 'number';
  }
  return false;
}

export function decodeCardDrag(raw: string): CardDragPayload | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    if ('source' in parsed && isSpendSource((parsed as CardDragPayload).source)) {
      const payload = parsed as CardDragPayload;
      if (
        typeof payload.number === 'number' &&
        (payload.sign === 'pos' || payload.sign === 'neg')
      ) {
        return payload;
      }
    }

    // Earlier demo payloads: `{ handIndex }` only.
    if (
      'handIndex' in parsed &&
      typeof (parsed as { handIndex: number }).handIndex === 'number' &&
      'number' in parsed &&
      'sign' in parsed
    ) {
      const legacy = parsed as { handIndex: number; number: number; sign: UiCard['sign'] };
      if (legacy.sign === 'pos' || legacy.sign === 'neg') {
        return {
          sign: legacy.sign,
          number: legacy.number,
          source: { kind: 'hand', index: legacy.handIndex },
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}
