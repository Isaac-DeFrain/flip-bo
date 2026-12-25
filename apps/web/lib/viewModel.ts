import type { GameStateReply } from '@flip-bo/engine-node/engine_pb';
import type { Pile } from '@flip-bo/engine-node/rules_pb';
import { CardSign } from '@flip-bo/engine-node/rules_pb';

import type { StoredGame } from './gameStore';
import { uiMoveFromProto } from './moveBridge';
import type { BoardSnapshot, PlayerRowState, UiCard } from './uiTypes';

function protoCardToUi(sign: CardSign, number: number): UiCard {
  return {
    sign: sign === CardSign.NEG ? 'neg' : 'pos',
    number,
  };
}

function pileToUi(pile: Pile): UiCard[] {
  return pile.cards.map((c) => protoCardToUi(c.sign, c.number));
}

function rowFromPlayer(
  seat: number,
  viewerSeat: number,
  state: NonNullable<GameStateReply['state']>,
): PlayerRowState {
  const player = state.players[seat - 1];
  const handCards = player?.hand.map((c) => protoCardToUi(c.sign, c.number)) ?? [];
  const deckCards = player?.playerDeck ?? [];

  return {
    seat,
    hand:
      seat === viewerSeat
        ? { kind: 'visible', cards: handCards }
        : { kind: 'hidden', count: handCards.length },
    playerDeck: {
      top: deckCards[0] ? protoCardToUi(deckCards[0].sign, deckCards[0].number) : undefined,
      count: deckCards.length,
    },
    scratchPiles: player?.scratchPiles.map(pileToUi) ?? [],
  };
}

/** Engine protobuf reply or persisted slice from the game store (same fields, no `$typeName`). */
export type GameStateReplySource = StoredGame | GameStateReply;

/** Pile counts come from the state: the engine sends exactly `rules.maxPiles` table and scratch piles. */
export function boardViewFromReply(
  reply: GameStateReplySource,
  viewerSeat: number,
  dialogText = '',
): BoardSnapshot {
  const state = reply.state;
  if (!state) {
    throw new Error('GameStateReply missing state');
  }

  /** Fixed pass-and-play layout: seat 1 bottom, seat 2 top (not rotated for viewer). */
  const bottomSeat = 1;
  const topSeat = 2;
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
    playedPiles: state.playedPiles.map(pileToUi),
    drawCount: state.drawPile.length,
    dialogText: dialogText || defaultDialog,
    currentPlayerSeat,
    viewerSeat,
    legalMoves: (reply.legalMoves ?? [])
      .map((m) => uiMoveFromProto(m))
      .filter((m): m is NonNullable<typeof m> => m !== null),
    winnerSeat,
  };
}
