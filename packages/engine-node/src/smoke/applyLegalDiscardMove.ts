import type { EngineConnection } from '../client.js';
import {
  encodeApplyMoveRequest,
  encodeDiscardMove,
  isGameStateResponse,
  parseGameStateReplyMeta,
  playableDiscardCardPayloads,
  currentPlayerIndex,
} from '../wire/protoBytes.js';
import { walkFields } from '../wire/walk.js';

/** Apply a one-card discard via `ApplyMove` until the engine accepts it. */
export async function applyLegalDiscardMove(
  conn: EngineConnection,
  statePayload: Buffer,
): Promise<{ move: Buffer; state: Buffer; legalMoveCount: number; winner?: number }> {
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
      const move = encodeDiscardMove(card, scratchPile);
      const resp = await conn.callRaw(encodeApplyMoveRequest(statePayload, move));
      if (isGameStateResponse(resp)) {
        let replyPayload: Buffer | undefined;
        for (const f of walkFields(resp)) {
          if (f.fieldNum === 4 && f.wireType === 2 && f.payload) {
            replyPayload = f.payload;
          }
        }

        if (!replyPayload) {
          throw new Error('apply_move: missing game_state payload');
        }

        const meta = parseGameStateReplyMeta(replyPayload);
        return {
          move,
          state: meta.state,
          legalMoveCount: meta.legalMoveCount,
          winner: meta.winner,
        };
      }
    }
  }

  throw new Error('apply_move: no legal single-discard move found');
}
