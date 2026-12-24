import type { StartedEngine } from '../startEngine.js';
import { connectEngine } from '../client.js';
import { encodeFrame } from '../frame.js';
import {
  encodeApplyTurnRequest,
  encodeNewGameRequest,
  parseErrorResponse,
  parseGameStateResponse,
  countRepeatedSubmessages,
} from '../wire/protoBytes.js';
import { applyLegalDiscardTurn } from './applyLegalDiscard.js';
import { smokeWireCases, STD_NUM_PLAYERS } from './fixtures.js';

export type SmokeResult = {
  lines: string[];
};

/** Same checks as `scripts/engine-smoke` (throws on failure). */
export async function runEngineSmoke(engine: StartedEngine): Promise<SmokeResult> {
  const lines: string[] = [];
  const conn = await connectEngine(engine.addr);
  try {
    conn.writeFramed(Buffer.concat(smokeWireCases.map((c) => encodeFrame(c.request))));
    const staticResponses = await conn.readRawFrames(smokeWireCases.length);
    smokeWireCases.forEach((c, i) => {
      const got = staticResponses[i];
      if (!got || !got.equals(c.response)) {
        throw new Error(`${c.name}: unexpected response`);
      }
      lines.push(`ok - ${c.name}`);
    });

    const newGameSeed = 42;
    const newGameResp = await conn.callRaw(encodeNewGameRequest(newGameSeed));
    const { state } = parseGameStateResponse(newGameResp);
    if (countRepeatedSubmessages(state, 4) !== STD_NUM_PLAYERS) {
      throw new Error('new_game: player count');
    }
    lines.push(`ok - new_game (seed ${newGameSeed})`);

    const { turn: appliedTurn, state: stateAfterTurn } = await applyLegalDiscardTurn(conn, state);
    if (stateAfterTurn.equals(state)) {
      throw new Error('apply_turn: state should change');
    }
    lines.push('ok - apply_turn (legal)');

    const illegalResp = await conn.callRaw(encodeApplyTurnRequest(stateAfterTurn, appliedTurn));
    parseErrorResponse(illegalResp, 'illegal_turn');
    lines.push('ok - apply_turn (obsolete turn -> illegal_turn)');
  } finally {
    conn.close();
  }
  return { lines };
}
