import { drawToMaxHand } from './drawHand';
import {
  DEMO_MAX_CARD_NUMBER,
  DEMO_MAX_HAND_SIZE,
  DEMO_MAX_PILES,
  gameSeats,
  nextPlayerSeat,
} from './demoRules';
import type { CardSpendSource } from './cardDrag';
import { afterTablePlay, cardsEqual, validPlayOnPile } from './playRules';
import { clampScratchSlotCount, padScratchPiles } from './scratchPiles';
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

function normalizeRowScratch(row: PlayerRowState): PlayerRowState {
  const scratchPiles = padScratchPiles(row.scratchPiles);
  const scratchSlotCount = clampScratchSlotCount(row.scratchSlotCount, scratchPiles);
  return { ...row, scratchPiles, scratchSlotCount };
}

function updateRow(
  snapshot: BoardSnapshot,
  seat: number,
  patch: Partial<PlayerRowState>,
): BoardSnapshot {
  if (snapshot.bottomPlayer.seat === seat) {
    return {
      ...snapshot,
      bottomPlayer: normalizeRowScratch({ ...snapshot.bottomPlayer, ...patch }),
    };
  }

  return {
    ...snapshot,
    topPlayer: normalizeRowScratch({ ...snapshot.topPlayer, ...patch }),
  };
}

function visibleHand(row: PlayerRowState): UiCard[] | null {
  return row.hand.kind === 'visible' ? row.hand.cards : null;
}

/** Spend the card at `source` (deck top, hand index, or scratch pile top). */
function takeCardFromSource(
  source: CardSpendSource,
  hand: UiCard[],
  deck: UiCard[],
  scratchPiles: UiCard[][],
  card: UiCard,
): { hand: UiCard[]; deck: UiCard[]; scratchPiles: UiCard[][] } | null {
  const piles = padScratchPiles(scratchPiles);

  if (source.kind === 'deck') {
    const top = deck[0];
    if (!top || !cardsEqual(top, card)) {
      return null;
    }

    return { hand, deck: deck.slice(1), scratchPiles: piles };
  }

  if (source.kind === 'hand') {
    const at = hand[source.index];
    if (!at || !cardsEqual(at, card)) {
      return null;
    }

    return { hand: hand.toSpliced(source.index, 1), deck, scratchPiles: piles };
  }

  if (source.pileIndex < 0 || source.pileIndex >= DEMO_MAX_PILES) {
    return null;
  }

  const pile = piles[source.pileIndex];
  const top = pile?.[0];
  if (!top || !cardsEqual(top, card)) {
    return null;
  }

  return {
    hand,
    deck,
    scratchPiles: piles.map((scratchPile, index) =>
      index === source.pileIndex ? scratchPile.slice(1) : scratchPile,
    ),
  };
}

/** Push discard onto the chosen scratch pile (list head = top; matches `Game.pushScratchCard`). */
function pushScratchDiscard(
  scratchPiles: UiCard[][],
  scratchIndex: number,
  card: UiCard,
): UiCard[][] {
  const piles = padScratchPiles(scratchPiles);
  return piles.map((pile, index) => (index === scratchIndex ? [card, ...pile] : pile));
}

function cardExposedBySource(row: PlayerRowState, source: CardSpendSource): UiCard | null {
  const hand = visibleHand(row);
  if (!hand) {
    return null;
  }

  if (source.kind === 'deck') {
    return row.playerDeck[0] ?? null;
  }

  if (source.kind === 'scratch') {
    return padScratchPiles(row.scratchPiles)[source.pileIndex]?.[0] ?? null;
  }

  return hand[source.index] ?? null;
}

function formatCard(card: UiCard): string {
  return `${card.sign === 'pos' ? '+' : '−'}${card.number}`;
}

/** Refill one seat to `DEMO_MAX_HAND_SIZE` from draw (reshuffling discard if needed). */
export function topUpHand(snapshot: BoardSnapshot, seat: number): BoardSnapshot {
  const row = rowForSeat(snapshot, seat);
  if (!row || row.hand.kind !== 'visible') {
    return snapshot;
  }

  const drawn = drawToMaxHand(
    row.hand.cards,
    snapshot.drawPile,
    snapshot.discard,
    snapshot.rngSeed,
    DEMO_MAX_HAND_SIZE,
  );

  const next = updateRow(snapshot, seat, { hand: { kind: 'visible', cards: drawn.hand } });
  return {
    ...next,
    drawPile: drawn.drawPile,
    discard: drawn.discard,
    rngSeed: drawn.rngSeed,
  };
}

/** Start-of-turn draw for the current seat (`Game.State.beginTurn`). */
export function beginTurn(snapshot: BoardSnapshot): BoardSnapshot {
  return topUpHand(snapshot, snapshot.currentPlayerSeat);
}

/** Play from the current player's hand or deck top onto a table pile when legal. */
export function tryPlayToPile(
  snapshot: BoardSnapshot,
  pileIndex: number,
  source: CardSpendSource,
): BoardSnapshot | null {
  if (snapshot.currentPlayerSeat !== snapshot.viewerSeat) {
    return null;
  }

  const seat = snapshot.currentPlayerSeat;
  const row = rowForSeat(snapshot, seat);
  if (!row) {
    return null;
  }

  const hand = visibleHand(row);
  if (!hand) {
    return null;
  }

  const card = cardExposedBySource(row, source);
  if (!card) {
    return null;
  }

  const pile = snapshot.playedPiles[pileIndex];
  if (pile === undefined || !validPlayOnPile(pile, card)) {
    return null;
  }

  const taken = takeCardFromSource(source, hand, row.playerDeck, row.scratchPiles, card);
  if (!taken) {
    return null;
  }

  const { playedPiles, discard } = afterTablePlay(
    snapshot.playedPiles,
    snapshot.discard,
    pileIndex,
    card,
    DEMO_MAX_CARD_NUMBER,
  );

  let next = updateRow(snapshot, seat, {
    hand: { kind: 'visible', cards: taken.hand },
    playerDeck: taken.deck,
    scratchPiles: taken.scratchPiles,
  });
  next = { ...next, playedPiles, discard };

  if (taken.deck.length === 0) {
    return { ...next, dialogText: `Player ${seat} wins!` };
  }

  if (taken.hand.length === 0) {
    next = topUpHand(next, seat);
  }

  const capped = card.number === DEMO_MAX_CARD_NUMBER;
  next = {
    ...next,
    dialogText: capped
      ? `Played ${formatCard(card)} — stack completed to discard.`
      : `Played ${formatCard(card)}. Discard to scratch to end turn.`,
  };
  return next;
}

/** Discard to scratch ends the turn and passes to the next seat. */
export function tryDiscardToScratch(
  snapshot: BoardSnapshot,
  source: CardSpendSource,
  scratchIndex: number,
): BoardSnapshot | null {
  if (snapshot.currentPlayerSeat !== snapshot.viewerSeat) {
    return null;
  }

  const seat = snapshot.currentPlayerSeat;
  const row = rowForSeat(snapshot, seat);
  if (!row || source.kind === 'deck') {
    return null;
  }

  const hand = visibleHand(row);
  if (!hand) {
    return null;
  }

  const card = cardExposedBySource(row, source);
  if (!card) {
    return null;
  }

  const taken = takeCardFromSource(source, hand, row.playerDeck, row.scratchPiles, card);
  if (!taken) {
    return null;
  }

  if (scratchIndex < 0 || scratchIndex >= DEMO_MAX_PILES) {
    return null;
  }

  const scratchPiles = pushScratchDiscard(taken.scratchPiles, scratchIndex, card);
  const scratchSlotCount = clampScratchSlotCount(row.scratchSlotCount, scratchPiles);

  const nextSeat = nextPlayerSeat(seat, gameSeats(snapshot));
  let next = updateRow(snapshot, seat, {
    hand: { kind: 'visible', cards: taken.hand },
    scratchPiles,
    scratchSlotCount,
  });

  if (row.playerDeck.length === 0) {
    return { ...next, dialogText: `Player ${seat} wins!` };
  }

  next = {
    ...next,
    currentPlayerSeat: nextSeat,
    dialogText: `Player ${nextSeat}'s turn. Drag a card onto a legal pile.`,
  };

  return topUpHand(next, nextSeat);
}

/** Win when the player's deck queue is empty (`Game.State.hasWon`). */
export function winnerSeat(snapshot: BoardSnapshot): number | null {
  for (const seat of gameSeats(snapshot)) {
    const row = rowForSeat(snapshot, seat);
    if (row && row.playerDeck.length === 0) {
      return seat;
    }
  }

  return null;
}

export function canInteractAsViewer(snapshot: BoardSnapshot): boolean {
  return winnerSeat(snapshot) === null && snapshot.currentPlayerSeat === snapshot.viewerSeat;
}
