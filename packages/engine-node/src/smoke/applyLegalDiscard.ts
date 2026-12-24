import type { EngineConnection } from '../client.js';
import {
  encodeApplyTurnRequest,
  encodeDiscardTurn,
  isGameStateResponse,
  parseGameStateResponse,
  playableDiscardCardPayloads,
  currentPlayerIndex,
} from '../wire/protoBytes.js';
import { walkFields } from '../wire/walk.js';

/**
 * Apply a one-card discard until the engine accepts it (no precomputed turn list).
 */
export async function applyLegalDiscardTurn(
  conn: EngineConnection,
  statePayload: Buffer,
): Promise<{ turn: Buffer; state: Buffer }> {
  const players: Buffer[] = [];
  for (const f of walkFields(statePayload)) {
    if (f.fieldNum === 4 && f.wireType === 2 && f.payload) {
      players.push(f.payload);
    }
  }

  const seat = currentPlayerIndex(statePayload);
  const player = players[seat];
  if (!player) {
    throw new Error('GameState missing current player');
  }

  const cards = playableDiscardCardPayloads(player);
  if (cards.length === 0) {
    throw new Error('current player has no hand card to discard');
  }

  for (let scratchPile = 0; scratchPile < 4; scratchPile += 1) {
    for (const card of cards) {
      const turn = encodeDiscardTurn(card, scratchPile);
      const resp = await conn.callRaw(encodeApplyTurnRequest(statePayload, turn));
      if (isGameStateResponse(resp)) {
        return { turn, state: parseGameStateResponse(resp).state };
      }
    }
  }

  throw new Error('apply_turn: no legal single-discard turn found');
}
