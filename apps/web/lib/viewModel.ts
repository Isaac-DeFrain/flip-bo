import { CardSign, type GameStateReply } from '@flip-bo/engine-node';

import type { StoredGame } from './gameStore';
import { GAME_MAX_PILES } from './gameConstants';
import { uiMoveFromProto } from './moveBridge';
import type { BoardSnapshot, PlayerRowState, UiCard } from './uiTypes';

function protoCardToUi(sign: CardSign, number: number): UiCard {
  return {
    sign: sign === CardSign.NEG ? 'neg' : 'pos',
    number,
  };
}

function scratchSlotCount(piles: UiCard[][]): number {
  const lastWithCards = piles.findLastIndex((pile) => pile.length > 0);
  const minimum = lastWithCards >= 0 ? lastWithCards + 1 : 1;
  return Math.min(GAME_MAX_PILES, Math.max(minimum, 1));
}

function rowFromPlayer(
  seat: number,
  viewerSeat: number,
  state: NonNullable<GameStateReply['state']>,
): PlayerRowState {
  const player = state.players[seat - 1];
  const handCards = player?.hand.map((c) => protoCardToUi(c.sign, c.number)) ?? [];
  const deckCards = player?.playerDeck ?? [];
  const scratchPiles =
    player?.scratchPiles.map((pile) => pile.cards.map((c) => protoCardToUi(c.sign, c.number))) ??
    [];

  while (scratchPiles.length < GAME_MAX_PILES) {
    scratchPiles.push([]);
  }

  const isViewer = seat === viewerSeat;
  return {
    seat,
    hand: isViewer
      ? { kind: 'visible', cards: handCards }
      : { kind: 'hidden', count: handCards.length },
    playerDeck: {
      top: deckCards[0] ? protoCardToUi(deckCards[0].sign, deckCards[0].number) : undefined,
      count: deckCards.length,
    },
    scratchPiles,
    scratchSlotCount: scratchSlotCount(scratchPiles),
  };
}

/** Engine protobuf reply or persisted slice from the game store (same fields, no `$typeName`). */
export type GameStateReplySource = StoredGame | GameStateReply;

export function boardViewFromReply(
  reply: GameStateReplySource,
  viewerSeat: number,
  dialogText = '',
): BoardSnapshot {
  const state = reply.state;
  if (!state) {
    throw new Error('GameStateReply missing state');
  }

  const opponentSeat = viewerSeat === 1 ? 2 : 1;
  const topSeat = opponentSeat;
  const bottomSeat = viewerSeat;
  const playedPiles = state.playedPiles.map((pile) =>
    pile.cards.map((c) => protoCardToUi(c.sign, c.number)),
  );

  while (playedPiles.length < GAME_MAX_PILES) {
    playedPiles.push([]);
  }

  const currentPlayerSeat = state.currentPlayer + 1;
  const winnerSeat =
    reply.winner !== undefined && reply.winner !== null ? Number(reply.winner) + 1 : null;
  const defaultDialog =
    winnerSeat !== null
      ? `Player ${winnerSeat} wins!`
      : `Player ${currentPlayerSeat}'s turn. Play cards, then drag one to scratch to end turn.`;

  return {
    topPlayer: rowFromPlayer(topSeat, viewerSeat, state),
    bottomPlayer: rowFromPlayer(bottomSeat, viewerSeat, state),
    playedPiles,
    drawCount: state.drawPile.length,
    dialogText: dialogText || defaultDialog,
    currentPlayerSeat,
    viewerSeat,
    legalMoves: reply.legalMoves
      .map((m) => uiMoveFromProto(m))
      .filter((m): m is NonNullable<typeof m> => m !== null),
    winnerSeat,
  };
}
