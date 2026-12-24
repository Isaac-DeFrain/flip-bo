import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import {
  ApplyPlayRequestSchema,
  GameStateReplySchema,
  NewGameRequestSchema,
  RequestSchema,
  ResponseSchema,
} from './gen/flip_bo/engine/v1/engine_pb.js';
import {
  CardSign,
  CardSchema,
  GameStateSchema,
  PerspectiveSchema,
  PileSchema,
  PlaySchema,
  PlayerPublicInfoSchema,
  PlayerStateSchema,
  RulesSchema,
} from './gen/flip_bo/rules/v1/rules_pb.js';

const sampleCard = create(CardSchema, { sign: CardSign.POS, number: 1 });

describe('flip_bo.rules.v1', () => {
  it('round-trips Rules including max_player_deck_size', () => {
    const msg = create(RulesSchema, {
      maxCardNumber: 12,
      maxPiles: 4,
      maxHandSize: 5,
      numPlayers: 2,
      maxPlayerDeckSize: 25,
    });
    const decoded = fromBinary(RulesSchema, toBinary(RulesSchema, msg));
    expect(decoded).toEqual(msg);
  });

  it('round-trips GameState, Perspective, and Play oneofs', () => {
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
    expect(fromBinary(GameStateSchema, toBinary(GameStateSchema, gameState))).toEqual(gameState);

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
    expect(fromBinary(PerspectiveSchema, toBinary(PerspectiveSchema, perspective))).toEqual(
      perspective,
    );

    const discardPlay = create(PlaySchema, {
      kind: { case: 'discard', value: { card: sampleCard } },
    });
    const playCard = create(PlaySchema, {
      kind: { case: 'playCard', value: { pile: 0, card: sampleCard } },
    });
    expect(fromBinary(PlaySchema, toBinary(PlaySchema, discardPlay))).toEqual(discardPlay);
    expect(fromBinary(PlaySchema, toBinary(PlaySchema, playCard))).toEqual(playCard);
  });
});

describe('flip_bo.engine.v1', () => {
  it('round-trips NewGame and ApplyPlay request shapes', () => {
    const newGame = create(RequestSchema, {
      payload: { case: 'newGame', value: create(NewGameRequestSchema, { seed: 99n }) },
    });
    expect(fromBinary(RequestSchema, toBinary(RequestSchema, newGame))).toEqual(newGame);

    const state = create(GameStateSchema, { currentPlayer: 0, rngState: 1n });
    const apply = create(RequestSchema, {
      payload: {
        case: 'applyPlay',
        value: create(ApplyPlayRequestSchema, {
          state,
          play: create(PlaySchema, {
            kind: { case: 'playCard', value: { pile: 2, card: sampleCard } },
          }),
        }),
      },
    });
    expect(fromBinary(RequestSchema, toBinary(RequestSchema, apply))).toEqual(apply);
  });

  it('round-trips GameStateReply with legal_plays', () => {
    const reply = create(ResponseSchema, {
      payload: {
        case: 'gameState',
        value: create(GameStateReplySchema, {
          state: create(GameStateSchema, { currentPlayer: 0, rngState: 7n }),
          legalPlays: [
            create(PlaySchema, {
              kind: { case: 'discard', value: { card: sampleCard } },
            }),
          ],
        }),
      },
    });
    expect(fromBinary(ResponseSchema, toBinary(ResponseSchema, reply))).toEqual(reply);
  });
});
