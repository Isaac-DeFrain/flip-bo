import { create } from '@bufbuild/protobuf';

import { callEngine } from '../client.js';
import {
  ApplyMoveRequestSchema,
  GameRulesRequestSchema,
  NewGameRequestSchema,
  RequestSchema,
} from '../gen/flip_bo/engine/v1/engine_pb.js';
import type { GameState, Rules } from '../gen/flip_bo/rules/v1/rules_pb.js';
import type { GameStateReply } from '../gen/flip_bo/engine/v1/engine_pb.js';
import type { Move } from '../gen/flip_bo/rules/v1/rules_pb.js';

export type EngineGameOk = { ok: true; reply: GameStateReply };
export type EngineGameErr = { ok: false; code: string; message: string };
export type EngineGameResult = EngineGameOk | EngineGameErr;

function parseGameReply(response: Awaited<ReturnType<typeof callEngine>>): EngineGameResult {
  if (response.payload.case === 'gameState' && response.payload.value) {
    return { ok: true, reply: response.payload.value };
  }

  if (response.payload.case === 'error' && response.payload.value) {
    return {
      ok: false,
      code: response.payload.value.code,
      message: response.payload.value.message,
    };
  }

  return {
    ok: false,
    code: 'unexpected_response',
    message: response.payload.case ?? 'unknown',
  };
}

export async function fetchGameRules(addr: string): Promise<Rules | null> {
  const response = await callEngine(
    create(RequestSchema, {
      payload: {
        case: 'gameRules',
        value: create(GameRulesRequestSchema),
      },
    }),
    { addr },
  );

  if (response.payload.case === 'gameRules' && response.payload.value.rules) {
    return response.payload.value.rules;
  }

  return null;
}

/** Omitting `rules` deals the engine's standard rules. */
export async function newGame(
  addr: string,
  seed: bigint,
  rules?: Rules,
): Promise<EngineGameResult> {
  const response = await callEngine(
    create(RequestSchema, {
      payload: {
        case: 'newGame',
        value: create(NewGameRequestSchema, { seed, rules }),
      },
    }),
    { addr },
  );

  return parseGameReply(response);
}

export async function applyMove(
  addr: string,
  state: GameState,
  move: Move,
): Promise<EngineGameResult> {
  const response = await callEngine(
    create(RequestSchema, {
      payload: {
        case: 'applyMove',
        value: create(ApplyMoveRequestSchema, { state, move }),
      },
    }),
    { addr },
  );

  return parseGameReply(response);
}
