import { walkFields } from './walk.js';
import { encodeVarint } from './varint.js';

export function encodeLenField(fieldNum: number, payload: Buffer): Buffer {
  const tag = encodeVarint((fieldNum << 3) | 2);
  const len = encodeVarint(payload.length);
  return Buffer.concat([tag, len, payload]);
}

export function encodeUintField(fieldNum: number, n: number | bigint): Buffer {
  const tag = encodeVarint((fieldNum << 3) | 0);
  return Buffer.concat([tag, encodeVarint(n)]);
}

/** `flip_bo.engine.v1.Request` `new_game`. */
export function encodeNewGameRequest(seed: number): Buffer {
  const newGame = encodeUintField(1, seed);
  return encodeLenField(3, newGame);
}

/** `flip_bo.engine.v1.Request` `apply_turn`. */
export function encodeApplyTurnRequest(statePayload: Buffer, turnPayload: Buffer): Buffer {
  const applyTurn = Buffer.concat([
    encodeLenField(1, statePayload),
    encodeLenField(2, turnPayload),
  ]);
  return encodeLenField(4, applyTurn);
}

/** Single `flip_bo.rules.v1.Move` discard (not wrapped in a turn). */
export function encodeDiscardMove(cardPayload: Buffer, scratchPile = 0): Buffer {
  const discard = Buffer.concat([encodeLenField(1, cardPayload), encodeUintField(2, scratchPile)]);
  return encodeLenField(1, discard);
}

/** `flip_bo.engine.v1.Request` `apply_move`. */
export function encodeApplyMoveRequest(statePayload: Buffer, movePayload: Buffer): Buffer {
  const applyMove = Buffer.concat([
    encodeLenField(1, statePayload),
    encodeLenField(2, movePayload),
  ]);

  return encodeLenField(5, applyMove);
}

export function encodeErrorResponse(code: string, message: string): Buffer {
  const field = (num: number, s: string) =>
    Buffer.concat([Buffer.from([(num << 3) | 2, s.length]), Buffer.from(s)]);

  const body = Buffer.concat([field(1, code), field(2, message)]);
  return Buffer.concat([Buffer.from([(3 << 3) | 2, body.length]), body]);
}

export function parseGameStateReply(replyPayload: Buffer): { state: Buffer } {
  const parsed = parseGameStateReplyMeta(replyPayload);
  return { state: parsed.state };
}

export function parseGameStateReplyMeta(replyPayload: Buffer): {
  state: Buffer;
  legalMoveCount: number;
  winner?: number;
} {
  let state: Buffer | undefined;
  let legalMoveCount = 0;
  let winner: number | undefined;

  for (const f of walkFields(replyPayload)) {
    if (f.fieldNum === 1 && f.wireType === 2) {
      state = f.payload;
    }

    if (f.fieldNum === 2 && f.wireType === 2) {
      legalMoveCount += 1;
    }

    if (f.fieldNum === 3 && f.wireType === 0) {
      winner = Number(f.varint);
    }
  }

  if (!state) {
    throw new Error('GameStateReply missing state');
  }
  return { state, legalMoveCount, winner };
}

/** `flip_bo.engine.v1.Response` with `game_state` set. */
export function parseGameStateResponse(responsePayload: Buffer): { state: Buffer } {
  for (const f of walkFields(responsePayload)) {
    if (f.fieldNum === 4 && f.wireType === 2 && f.payload) {
      return parseGameStateReply(f.payload);
    }
  }

  throw new Error('Response missing game_state payload');
}

export function parseErrorResponse(responsePayload: Buffer, expectedCode: string): void {
  for (const f of walkFields(responsePayload)) {
    if (f.fieldNum === 3 && f.wireType === 2 && f.payload) {
      let code: string | undefined;
      for (const ef of walkFields(f.payload)) {
        if (ef.fieldNum === 1 && ef.wireType === 2 && ef.payload) {
          code = ef.payload.toString('utf8');
        }
      }

      if (code !== expectedCode) {
        throw new Error(`expected error code ${expectedCode}, got ${code ?? '(none)'}`);
      }

      return;
    }
  }

  throw new Error(`Response missing error payload (expected ${expectedCode})`);
}

/** `flip_bo.rules.v1.Turn` with a single discard move. */
export function encodeDiscardTurn(cardPayload: Buffer, scratchPile = 0): Buffer {
  const discard = Buffer.concat([encodeLenField(1, cardPayload), encodeUintField(2, scratchPile)]);
  const move = encodeLenField(1, discard);
  return encodeLenField(1, move);
}

export function currentPlayerIndex(statePayload: Buffer): number {
  for (const f of walkFields(statePayload)) {
    if (f.fieldNum === 5 && f.wireType === 0) {
      return Number(f.varint);
    }
  }

  throw new Error('GameState missing current_player');
}

export function countRepeatedSubmessages(statePayload: Buffer, fieldNum: number): number {
  let n = 0;
  for (const f of walkFields(statePayload)) {
    if (f.fieldNum === fieldNum && f.wireType === 2) {
      n += 1;
    }
  }

  return n;
}

export function isGameStateResponse(responsePayload: Buffer): boolean {
  for (const f of walkFields(responsePayload)) {
    if (f.fieldNum === 4 && f.wireType === 2) {
      return true;
    }
  }

  return false;
}

/** Hand cards and scratch pile tops (legal discard sources; not deck top). */
export function playableDiscardCardPayloads(playerStatePayload: Buffer): Buffer[] {
  const hand: Buffer[] = [];
  const scratchTops: Buffer[] = [];
  for (const f of walkFields(playerStatePayload)) {
    if (f.fieldNum === 1 && f.wireType === 2 && f.payload) {
      hand.push(f.payload);
    }

    if (f.fieldNum === 2 && f.wireType === 2 && f.payload) {
      scratchTops.push(...scratchTopsFromPilePayload(f.payload));
    }
  }

  const seen = new Set<string>();
  const out: Buffer[] = [];
  for (const payload of [...hand, ...scratchTops]) {
    const key = payload.toString('hex');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(payload);
    }
  }

  return out;
}

function scratchTopsFromPilePayload(pilePayload: Buffer): Buffer[] {
  for (const f of walkFields(pilePayload)) {
    if (f.fieldNum === 1 && f.wireType === 2 && f.payload) {
      return [f.payload];
    }
  }

  return [];
}

/** Hand, deck top, and scratch pile tops, deduped (matches engine table-play card sources). */
export function playableCardPayloads(playerStatePayload: Buffer): Buffer[] {
  const hand: Buffer[] = [];
  const deck: Buffer[] = [];
  const scratchTops: Buffer[] = [];
  for (const f of walkFields(playerStatePayload)) {
    if (f.fieldNum === 1 && f.wireType === 2 && f.payload) {
      hand.push(f.payload);
    }

    if (f.fieldNum === 2 && f.wireType === 2 && f.payload) {
      scratchTops.push(...scratchTopsFromPilePayload(f.payload));
    }

    if (f.fieldNum === 3 && f.wireType === 2 && f.payload) {
      deck.push(f.payload);
    }
  }

  const seen = new Set<string>();
  const out: Buffer[] = [];
  for (const payload of [...hand, ...deck.slice(0, 1), ...scratchTops]) {
    const key = payload.toString('hex');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(payload);
    }
  }

  return out;
}
