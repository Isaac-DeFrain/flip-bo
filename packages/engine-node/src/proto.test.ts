import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import type { GenMessage } from '@bufbuild/protobuf/codegenv2';
import type { Message } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import {
  ApplyTurnRequestSchema,
  GameStateReplySchema,
  NewGameRequestSchema,
  RequestSchema,
  ResponseSchema,
} from './gen/flip_bo/engine/v1/engine_pb.js';
import {
  CardSign,
  CardSchema,
  GameStateSchema,
  MoveSchema,
  PerspectiveSchema,
  PileSchema,
  PlayerPublicInfoSchema,
  PlayerStateSchema,
  RulesSchema,
  TurnSchema,
} from './gen/flip_bo/rules/v1/rules_pb.js';

const sampleCard = create(CardSchema, { sign: CardSign.POS, number: 1 });

function roundTrip<T extends Message>(schema: GenMessage<T>, msg: T): T {
  return fromBinary(schema, toBinary(schema, msg));
}

function expectRoundTrip<T extends Message>(schema: GenMessage<T>, msg: T): void {
  expect(roundTrip(schema, msg)).toEqual(msg);
}

describe('flip_bo.rules.v1', () => {
  it('round-trips Rules including max_player_deck_size', () => {
    const msg = create(RulesSchema, {
      maxCardNumber: 12,
      maxPiles: 4,
      maxHandSize: 5,
      numPlayers: 2,
      maxPlayerDeckSize: 25,
    });
    expectRoundTrip(RulesSchema, msg);
  });

  it('round-trips GameState, Perspective, Move, and Turn', () => {
    const pile = create(PileSchema, { cards: [sampleCard] });
    const gameState = create(GameStateSchema, {
      playedPiles: [pile],
      drawPile: [sampleCard],
      discardPile: [],
      players: [
        create(PlayerStateSchema, {
          hand: [sampleCard],
          scratchPiles: [pile],
          playerDeck: [],
        }),
      ],
      currentPlayer: 0,
      rngState: 42n,
    });
    expectRoundTrip(GameStateSchema, gameState);

    const perspective = create(PerspectiveSchema, {
      myHand: [sampleCard],
      byPlayer: [
        create(PlayerPublicInfoSchema, {
          deckTop: sampleCard,
          deckCardCount: 3,
          scratchPiles: [pile],
        }),
      ],
      playedPiles: [pile],
      currentPlayer: 1,
    });
    expectRoundTrip(PerspectiveSchema, perspective);

    const discardMove = create(MoveSchema, {
      kind: { case: 'discard', value: { card: sampleCard } },
    });
    const playCardMove = create(MoveSchema, {
      kind: { case: 'playCard', value: { pile: 0, card: sampleCard } },
    });
    expectRoundTrip(MoveSchema, discardMove);
    expectRoundTrip(MoveSchema, playCardMove);

    const turn = create(TurnSchema, { moves: [discardMove, playCardMove] });
    expectRoundTrip(TurnSchema, turn);
  });
});

describe('flip_bo.engine.v1', () => {
  it('round-trips NewGame and ApplyTurn request shapes', () => {
    const newGame = create(RequestSchema, {
      payload: { case: 'newGame', value: create(NewGameRequestSchema, { seed: 99n }) },
    });
    expectRoundTrip(RequestSchema, newGame);

    const state = create(GameStateSchema, { currentPlayer: 0, rngState: 1n });
    const apply = create(RequestSchema, {
      payload: {
        case: 'applyTurn',
        value: create(ApplyTurnRequestSchema, {
          state,
          turn: create(TurnSchema, {
            moves: [
              create(MoveSchema, {
                kind: { case: 'playCard', value: { pile: 2, card: sampleCard } },
              }),
            ],
          }),
        }),
      },
    });
    expectRoundTrip(RequestSchema, apply);
  });

  it('round-trips GameStateReply with legal_moves', () => {
    const reply = create(ResponseSchema, {
      payload: {
        case: 'gameState',
        value: create(GameStateReplySchema, {
          state: create(GameStateSchema, { currentPlayer: 0, rngState: 7n }),
          legalMoves: [
            create(MoveSchema, {
              kind: { case: 'discard', value: { card: sampleCard } },
            }),
          ],
        }),
      },
    });
    expectRoundTrip(ResponseSchema, reply);
  });
});
