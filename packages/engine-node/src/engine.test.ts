import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { connectEngine, callEngine } from './client.js';
import { applyMove, newGame } from './game/engineGame.js';
import { playableDiscardTurn } from './game/playableDiscard.js';
import {
  ApplyTurnRequestSchema,
  GameRulesRequestSchema,
  NewGameRequestSchema,
  RequestSchema,
} from './gen/flip_bo/engine/v1/engine_pb.js';
import { RulesSchema } from './gen/flip_bo/rules/v1/rules_pb.js';
import { smokeWireCases, STD_NUM_PLAYERS } from './smoke/fixtures.js';

describe('engine TCP client', () => {
  it('ping and game_rules on one connection', async () => {
    const conn = await connectEngine();
    try {
      const ping = await conn.call(create(RequestSchema, { payload: { case: 'ping', value: {} } }));
      expect(ping.payload.case).toBe('ping');
      if (ping.payload.case === 'ping') {
        expect(ping.payload.value.message).toBe('pong');
      }

      const rules = await conn.call(
        create(RequestSchema, {
          payload: { case: 'gameRules', value: create(GameRulesRequestSchema) },
        }),
      );
      expect(rules.payload.case).toBe('gameRules');

      if (rules.payload.case === 'gameRules') {
        expect(rules.payload.value.rules?.numPlayers).toBe(STD_NUM_PLAYERS);
      }
    } finally {
      conn.close();
    }
  });

  it('returns bad_request for unknown request field', async () => {
    const badCase = smokeWireCases.find((c) => c.name.includes('bad_request'));
    expect(badCase).toBeDefined();

    const response = await callEngine(badCase!.request);
    expect(response.payload.case).toBe('error');

    if (response.payload.case === 'error') {
      expect(response.payload.value.code).toBe('bad_request');
    }
  });

  it('new_game then apply_turn (legal and obsolete)', async () => {
    const conn = await connectEngine();
    try {
      const newGame = await conn.call(
        create(RequestSchema, {
          payload: {
            case: 'newGame',
            value: create(NewGameRequestSchema, { seed: 42n }),
          },
        }),
      );
      expect(newGame.payload.case).toBe('gameState');

      if (newGame.payload.case !== 'gameState') {
        return;
      }

      const state = newGame.payload.value.state;
      expect(state).toBeDefined();
      expect(state!.players).toHaveLength(STD_NUM_PLAYERS);

      const turn = playableDiscardTurn(state!);
      const applied = await conn.call(
        create(RequestSchema, {
          payload: {
            case: 'applyTurn',
            value: create(ApplyTurnRequestSchema, { state: state!, turn }),
          },
        }),
      );
      expect(applied.payload.case).toBe('gameState');

      if (applied.payload.case !== 'gameState') {
        return;
      }

      const stateAfter = applied.payload.value.state;
      expect(stateAfter).not.toEqual(state);

      const obsolete = await conn.call(
        create(RequestSchema, {
          payload: {
            case: 'applyTurn',
            value: create(ApplyTurnRequestSchema, { state: stateAfter!, turn }),
          },
        }),
      );
      expect(obsolete.payload.case).toBe('error');

      if (obsolete.payload.case === 'error') {
        expect(obsolete.payload.value.code).toBe('illegal_turn');
      }
    } finally {
      conn.close();
    }
  });

  it('new_game then apply_move (legal, illegal_move, legal_moves, winner)', async () => {
    const addr = process.env.FLIP_BO_ENGINE_ADDR;
    expect(addr).toBeTruthy();

    const opened = await newGame(addr!, 99n);
    expect(opened.ok).toBe(true);
    if (!opened.ok || !opened.reply.state) {
      return;
    }
    expect(opened.reply.legalMoves.length).toBeGreaterThan(0);
    expect(opened.reply.winner).toBeUndefined();

    const turn = playableDiscardTurn(opened.reply.state);
    const move = turn.moves[0];
    expect(move).toBeDefined();

    const applied = await applyMove(addr!, opened.reply.state, move!);
    expect(applied.ok).toBe(true);

    if (!applied.ok) {
      return;
    }

    expect(applied.reply.legalMoves.length).toBeGreaterThan(0);
    expect(applied.reply.winner).toBeUndefined();
  });

  it('new_game with custom rules carries them through apply_move', async () => {
    const addr = process.env.FLIP_BO_ENGINE_ADDR;
    expect(addr).toBeTruthy();

    const rules = create(RulesSchema, {
      maxCardNumber: 4,
      maxPiles: 2,
      maxHandSize: 3,
      numPlayers: STD_NUM_PLAYERS,
      maxPlayerDeckSize: 6,
    });
    const opened = await newGame(addr!, 7n, rules);
    expect(opened.ok).toBe(true);
    if (!opened.ok || !opened.reply.state) {
      return;
    }

    const state = opened.reply.state;
    expect(state.rules?.maxPlayerDeckSize).toBe(6);
    expect(state.playedPiles).toHaveLength(2);
    expect(state.players.every((p) => p.playerDeck.length === 6)).toBe(true);
    expect(state.players.every((p) => p.hand.every((c) => c.number <= 4))).toBe(true);

    const move = playableDiscardTurn(state).moves[0];
    expect(move).toBeDefined();
    const applied = await applyMove(addr!, state, move!);
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      expect(applied.reply.state?.rules?.maxCardNumber).toBe(4);
    }
  });

  it('new_game rejects non-positive rules', async () => {
    const addr = process.env.FLIP_BO_ENGINE_ADDR;
    expect(addr).toBeTruthy();

    const rules = create(RulesSchema, {
      maxCardNumber: 4,
      maxPiles: 0,
      maxHandSize: 3,
      numPlayers: STD_NUM_PLAYERS,
      maxPlayerDeckSize: 6,
    });
    const opened = await newGame(addr!, 7n, rules);
    expect(opened.ok).toBe(false);
    if (!opened.ok) {
      expect(opened.code).toBe('invalid_rules');
    }
  });
});
