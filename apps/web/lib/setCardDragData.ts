import { CARD_DRAG_MIME, encodeCardDrag, type CardDragPayload } from './cardDrag';

/** Set drag payload (custom MIME + text/plain fallback for WebKit). */
export function setCardDragData(dataTransfer: DataTransfer, payload: CardDragPayload): void {
  const encoded = encodeCardDrag(payload);
  dataTransfer.setData(CARD_DRAG_MIME, encoded);
  dataTransfer.setData('text/plain', encoded);
}

export function readCardDragData(dataTransfer: DataTransfer): string {
  const custom = dataTransfer.getData(CARD_DRAG_MIME);
  if (custom) {
    return custom;
  }
  return dataTransfer.getData('text/plain');
}
