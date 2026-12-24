import { validPlayOnPile } from './playRules';
import type { BoardSnapshot, PlayerRowState, UiCard } from './uiTypes';

function rowForSeat(snapshot: BoardSnapshot, seat: number): PlayerRowState | undefined {
  if (snapshot.bottomPlayer.seat === seat) {
    return snapshot.bottomPlayer;
  }
  if (snapshot.topPlayer.seat === seat) {
    return snapshot.topPlayer;
  }
  return undefined;
}

function setRowHand(snapshot: BoardSnapshot, seat: number, cards: UiCard[]): BoardSnapshot {
  const hand = { kind: 'visible' as const, cards };
  if (snapshot.bottomPlayer.seat === seat) {
    return { ...snapshot, bottomPlayer: { ...snapshot.bottomPlayer, hand } };
  }
  return { ...snapshot, topPlayer: { ...snapshot.topPlayer, hand } };
}

export type PlayToPileRequest = {
  card: UiCard;
  handIndex: number;
  pileIndex: number;
};

/** Play from the current player's visible hand onto a table pile when legal. */
export function tryPlayToPile(
  snapshot: BoardSnapshot,
  { handIndex, pileIndex }: Omit<PlayToPileRequest, 'card'>,
): BoardSnapshot | null {
  const seat = snapshot.currentPlayerSeat;
  const row = rowForSeat(snapshot, seat);
  if (!row || row.hand.kind !== 'visible') {
    return null;
  }

  const card = row.hand.cards[handIndex];
  if (!card) {
    return null;
  }

  const pile = snapshot.playedPiles[pileIndex];
  if (!pile || !validPlayOnPile(pile, card)) {
    return null;
  }

  const handCards = row.hand.cards.toSpliced(handIndex, 1);
  const playedPiles = snapshot.playedPiles.map((stack, index) =>
    index === pileIndex ? [card, ...stack] : stack,
  );

  let next = setRowHand(snapshot, seat, handCards);
  next = { ...next, playedPiles };
  next = {
    ...next,
    dialogText: `Played ${card.sign === 'pos' ? '+' : '−'}${card.number} on pile ${pileIndex + 1}.`,
  };
  return next;
}

export function canInteractAsViewer(snapshot: BoardSnapshot): boolean {
  return snapshot.currentPlayerSeat === snapshot.viewerSeat;
}

export function viewerHand(snapshot: BoardSnapshot): UiCard[] | undefined {
  const row = rowForSeat(snapshot, snapshot.viewerSeat);
  if (!row || row.hand.kind !== 'visible') {
    return undefined;
  }
  return row.hand.cards;
}
