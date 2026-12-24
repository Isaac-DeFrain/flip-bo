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

/** Prefer deck top over an identical card in hand (matches `Game.takePlayerCard`). */
export function takePlayerCard(
  hand: UiCard[],
  deck: UiCard[],
  card: UiCard,
): { hand: UiCard[]; deck: UiCard[] } | null {
  const deckTop = deck[0];
  if (deckTop && cardsEqual(deckTop, card)) {
    return { hand, deck: deck.slice(1) };
  }

  const handIndex = hand.findIndex((c) => cardsEqual(c, card));
  if (handIndex >= 0) {
    return { hand: hand.toSpliced(handIndex, 1), deck };
  }

  return null;
}

type SpentCard = {
  card: UiCard;
  hand: UiCard[];
  playerDeck: UiCard[];
  scratchPiles: UiCard[][];
};

function spendFromSource(row: PlayerRowState, source: CardSpendSource): SpentCard | null {
  const hand = visibleHand(row);
  if (!hand) {
    return null;
  }

  const scratchPiles = padScratchPiles(row.scratchPiles);

  if (source.kind === 'scratch') {
    const card = scratchPiles[source.pileIndex]?.[0];
    if (!card) {
      return null;
    }
    return {
      card,
      hand,
      playerDeck: row.playerDeck,
      scratchPiles: scratchPiles.map((pile, index) =>
        index === source.pileIndex ? pile.slice(1) : pile,
      ),
    };
  }

  if (source.kind === 'deck') {
    const card = row.playerDeck[0];
    if (!card) {
      return null;
    }
    return {
      card,
      hand,
      playerDeck: row.playerDeck.slice(1),
      scratchPiles,
    };
  }

  const card = hand[source.index];
  if (!card) {
    return null;
  }
  return {
    card,
    hand: hand.toSpliced(source.index, 1),
    playerDeck: row.playerDeck,
    scratchPiles,
  };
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

  const spent = spendFromSource(row, source);
  if (!spent) {
    return null;
  }

  const pile = snapshot.playedPiles[pileIndex];
  if (!pile || !validPlayOnPile(pile, spent.card)) {
    return null;
  }

  const { playedPiles, discard } = afterTablePlay(
    snapshot.playedPiles,
    snapshot.discard,
    pileIndex,
    spent.card,
    DEMO_MAX_CARD_NUMBER,
  );

  let next = updateRow(snapshot, seat, {
    hand: { kind: 'visible', cards: spent.hand },
    playerDeck: spent.playerDeck,
    scratchPiles: spent.scratchPiles,
  });
  next = { ...next, playedPiles, discard };

  if (spent.playerDeck.length === 0) {
    return { ...next, dialogText: `Player ${seat} wins!` };
  }

  if (spent.hand.length === 0) {
    next = topUpHand(next, seat);
  }

  const capped = spent.card.number === DEMO_MAX_CARD_NUMBER;
  next = {
    ...next,
    dialogText: capped
      ? `Played ${formatCard(spent.card)} — stack completed to discard.`
      : `Played ${formatCard(spent.card)}. Discard to scratch to end turn.`,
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
  if (!row) {
    return null;
  }

  const spent = spendFromSource(row, source);
  if (!spent) {
    return null;
  }

  const normalized = normalizeRowScratch({ ...row, scratchPiles: spent.scratchPiles });
  if (scratchIndex < 0 || scratchIndex >= DEMO_MAX_PILES) {
    return null;
  }

  let scratchSlotCount = normalized.scratchSlotCount;
  if (scratchIndex >= scratchSlotCount) {
    if (scratchIndex !== scratchSlotCount) {
      return null;
    }
    scratchSlotCount = scratchIndex + 1;
  }

  const scratchPiles = normalized.scratchPiles.map((pile, index) =>
    index === scratchIndex ? [spent.card, ...pile] : pile,
  );

  const nextSeat = nextPlayerSeat(seat, gameSeats(snapshot));

  let next = updateRow(snapshot, seat, {
    hand: { kind: 'visible', cards: spent.hand },
    playerDeck: spent.playerDeck,
    scratchPiles,
    scratchSlotCount,
  });

  if (spent.playerDeck.length === 0) {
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
