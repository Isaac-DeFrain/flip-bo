// Smoke test for the flip-bo-engine daemon: spawns it, sends framed
// requests on one connection, and checks each response.
// Usage: node scripts/engine-smoke.mjs  (build the engine first)

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 10_000;

/** Matches FlipBo.Rules.stdRules.numPlayers */
const STD_NUM_PLAYERS = 2;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engineBin =
  process.env.FLIP_BO_ENGINE ?? path.join(repoRoot, 'lean/.lake/build/bin/flip-bo-engine');

function encodeVarint(n) {
  const out = [];
  let v = BigInt(n);
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  out.push(Number(v));
  return Buffer.from(out);
}

function readVarint(buf, i) {
  let shift = 0n;
  let result = 0n;
  while (i < buf.length) {
    const b = BigInt(buf[i]);
    i += 1;
    result |= (b & 0x7fn) << shift;
    if ((b & 0x80n) === 0n) {
      return [result, i];
    }
    shift += 7n;
    if (shift > 63n) {
      throw new Error('varint too long');
    }
  }
  throw new Error('truncated varint');
}

function encodeLenField(fieldNum, payload) {
  const tag = encodeVarint((fieldNum << 3) | 2);
  const len = encodeVarint(payload.length);
  return Buffer.concat([tag, len, payload]);
}

function encodeUintField(fieldNum, n) {
  const tag = encodeVarint((fieldNum << 3) | 0);
  return Buffer.concat([tag, encodeVarint(n)]);
}

/** @param {Buffer} buf */
function* walkFields(buf) {
  let i = 0;
  while (i < buf.length) {
    const [key, j] = readVarint(buf, i);
    const fieldNum = Number(key >> 3n);
    const wireType = Number(key & 7n);
    if (wireType === 0) {
      const [val, k] = readVarint(buf, j);
      yield { fieldNum, wireType, varint: val };
      i = k;
    } else if (wireType === 2) {
      const [len, k] = readVarint(buf, j);
      const payload = buf.subarray(k, k + Number(len));
      yield { fieldNum, wireType, payload };
      i = k + Number(len);
    } else if (wireType === 1) {
      i = j + 8;
    } else if (wireType === 5) {
      i = j + 4;
    } else {
      throw new Error(`unsupported wire type ${wireType}`);
    }
  }
}

/** flip_bo.engine.v1.Request new_game */
function encodeNewGameRequest(seed) {
  const newGame = encodeUintField(1, seed);
  return encodeLenField(3, newGame);
}

/** flip_bo.engine.v1.Request apply_turn */
function encodeApplyTurnRequest(statePayload, turnPayload) {
  const applyTurn = Buffer.concat([
    encodeLenField(1, statePayload),
    encodeLenField(2, turnPayload),
  ]);
  return encodeLenField(4, applyTurn);
}

function errorResponse(code, message) {
  const field = (num, s) =>
    Buffer.concat([Buffer.from([(num << 3) | 2, s.length]), Buffer.from(s)]);
  const body = Buffer.concat([field(1, code), field(2, message)]);
  return Buffer.concat([Buffer.from([(3 << 3) | 2, body.length]), body]);
}

/**
 * @returns {{ state: Buffer }}
 */
function parseGameStateReply(replyPayload) {
  /** @type {Buffer | undefined} */
  let state;
  for (const f of walkFields(replyPayload)) {
    if (f.fieldNum === 1 && f.wireType === 2) {
      state = f.payload;
    }
  }
  assert.ok(state, 'GameStateReply missing state');
  return { state };
}

/**
 * @param {Buffer} responsePayload flip_bo.engine.v1.Response bytes
 */
function parseGameStateResponse(responsePayload) {
  for (const f of walkFields(responsePayload)) {
    if (f.fieldNum === 4 && f.wireType === 2) {
      return parseGameStateReply(f.payload);
    }
  }
  throw new Error('Response missing game_state payload');
}

/**
 * @param {Buffer} responsePayload
 * @param {string} expectedCode
 */
function parseErrorResponse(responsePayload, expectedCode) {
  for (const f of walkFields(responsePayload)) {
    if (f.fieldNum === 3 && f.wireType === 2) {
      /** @type {string | undefined} */
      let code;
      for (const ef of walkFields(f.payload)) {
        if (ef.fieldNum === 1 && ef.wireType === 2) {
          code = ef.payload.toString('utf8');
        }
      }
      assert.equal(code, expectedCode);
      return;
    }
  }
  throw new Error(`Response missing error payload (expected ${expectedCode})`);
}

/** @param {Buffer} cardPayload flip_bo.rules.v1.Card */
function encodeDiscardTurn(cardPayload) {
  const discard = encodeLenField(1, cardPayload);
  const move = encodeLenField(1, discard);
  return encodeLenField(1, move);
}

/** Hand cards plus deck top, deduped (matches engine playable-card sources). */
function playableCardPayloads(playerStatePayload) {
  const hand = [];
  const deck = [];
  for (const f of walkFields(playerStatePayload)) {
    if (f.fieldNum === 1 && f.wireType === 2) {
      hand.push(f.payload);
    }
    if (f.fieldNum === 3 && f.wireType === 2) {
      deck.push(f.payload);
    }
  }
  const seen = new Set();
  /** @type {Buffer[]} */
  const out = [];
  for (const payload of [...hand, ...deck.slice(0, 1)]) {
    const key = payload.toString('hex');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(payload);
    }
  }
  return out;
}

/** @param {Buffer} statePayload flip_bo.rules.v1.GameState */
function currentPlayerIndex(statePayload) {
  for (const f of walkFields(statePayload)) {
    if (f.fieldNum === 5 && f.wireType === 0) {
      return Number(f.varint);
    }
  }
  throw new Error('GameState missing current_player');
}

/** @param {Buffer} responsePayload flip_bo.engine.v1.Response */
function isGameStateResponse(responsePayload) {
  for (const f of walkFields(responsePayload)) {
    if (f.fieldNum === 4 && f.wireType === 2) {
      return true;
    }
  }
  return false;
}

/**
 * Apply a one-card discard until the engine accepts it (no precomputed turn list).
 * @returns {Promise<{ turn: Buffer, state: Buffer }>}
 */
async function applyLegalDiscardTurn(socket, reader, statePayload) {
  const players = [];
  for (const f of walkFields(statePayload)) {
    if (f.fieldNum === 4 && f.wireType === 2) {
      players.push(f.payload);
    }
  }
  const seat = currentPlayerIndex(statePayload);
  assert.ok(players[seat], 'GameState missing current player');
  const cards = playableCardPayloads(players[seat]);
  assert.ok(cards.length > 0, 'current player has no playable cards');
  for (const card of cards) {
    const turn = encodeDiscardTurn(card);
    const [resp] = await writeAndRead(socket, reader, encodeApplyTurnRequest(statePayload, turn));
    if (isGameStateResponse(resp)) {
      return { turn, state: parseGameStateResponse(resp).state };
    }
  }
  throw new Error('apply_turn: no legal single-discard turn found');
}

/** @param {Buffer} statePayload flip_bo.rules.v1.GameState */
function countRepeatedSubmessages(statePayload, fieldNum) {
  let n = 0;
  for (const f of walkFields(statePayload)) {
    if (f.fieldNum === fieldNum && f.wireType === 2) {
      n += 1;
    }
  }
  return n;
}

// Encoded flip_bo.engine.v1.Request / Response payloads.
const staticCases = [
  {
    name: 'ping',
    request: [0x0a, 0x00],
    response: Buffer.concat([Buffer.from([0x0a, 0x06, 0x0a, 0x04]), Buffer.from('pong')]),
  },
  {
    name: 'game rules',
    request: [0x12, 0x00],
    response: Buffer.from([
      0x12, 0x0c, 0x0a, 0x0a, 0x08, 0x0c, 0x10, 0x04, 0x18, 0x05, 0x20, 0x02, 0x28, 0x19,
    ]),
  },
  {
    name: 'unknown field -> bad_request',
    request: [0x08, 0x01],
    response: errorResponse('bad_request', 'unrecognized or empty request'),
  },
];

function frame(payload) {
  const header = Buffer.alloc(4);
  header.writeUInt32BE(payload.length);
  return Buffer.concat([header, Buffer.from(payload)]);
}

async function startEngine() {
  const engine = spawn(engineBin, ['serve'], { stdio: ['ignore', 'inherit', 'pipe'] });
  let stderr = '';
  for await (const chunk of engine.stderr) {
    stderr += chunk;
    const match = stderr.match(/ENGINE_PORT=(\d+)/);
    if (match) {
      return { engine, port: Number(match[1]) };
    }
  }
  throw new Error(`engine exited before reporting ENGINE_PORT; stderr:\n${stderr}`);
}

/**
 * One framed-read pump per connection. Dropping a `for await` mid-stream aborts the socket reader.
 */
function createFrameReader(socket) {
  let buf = Buffer.alloc(0);
  /** @type {{ resolve: (frame: Buffer) => void; reject: (err: Error) => void }[]} */
  const waiters = [];
  let closed = false;

  const failWaiters = (err) => {
    while (waiters.length > 0) {
      waiters.shift().reject(err);
    }
  };

  const tryDrain = () => {
    while (waiters.length > 0 && buf.length >= 4) {
      const len = buf.readUInt32BE(0);
      if (buf.length < 4 + len) {
        return;
      }
      const payload = buf.subarray(4, 4 + len);
      buf = buf.subarray(4 + len);
      waiters.shift().resolve(payload);
    }
    if (closed && waiters.length > 0) {
      failWaiters(new Error('connection closed before frame'));
    }
  };

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    tryDrain();
  });

  socket.on('end', () => {
    closed = true;
    tryDrain();
  });

  socket.on('error', (err) => {
    closed = true;
    failWaiters(err instanceof Error ? err : new Error(String(err)));
  });

  const readFrame = () =>
    new Promise((resolve, reject) => {
      waiters.push({ resolve, reject });
      tryDrain();
    });

  const readFrames = async (count) => {
    const out = [];
    for (let i = 0; i < count; i += 1) {
      out.push(await readFrame());
    }
    return out;
  };

  return { readFrames };
}

async function writeAndRead(socket, reader, requestPayload, count = 1) {
  socket.write(frame(requestPayload));
  return reader.readFrames(count);
}

async function main() {
  const { engine, port } = await startEngine();
  try {
    const socket = net.connect(port, '127.0.0.1');
    await once(socket, 'connect');
    const reader = createFrameReader(socket);

    socket.write(Buffer.concat(staticCases.map((c) => frame(c.request))));
    const staticResponses = await reader.readFrames(staticCases.length);
    staticCases.forEach((c, i) => {
      assert.deepEqual(staticResponses[i], c.response, `${c.name}: unexpected response`);
      console.log(`ok - ${c.name}`);
    });

    const newGameSeed = 42;
    const [newGameResp] = await writeAndRead(socket, reader, encodeNewGameRequest(newGameSeed));
    const { state } = parseGameStateResponse(newGameResp);
    assert.equal(countRepeatedSubmessages(state, 4), STD_NUM_PLAYERS, 'new_game: player count');
    console.log(`ok - new_game (seed ${newGameSeed})`);

    const { turn: appliedTurn, state: stateAfterTurn } = await applyLegalDiscardTurn(
      socket,
      reader,
      state,
    );
    assert.notDeepEqual(stateAfterTurn, state, 'apply_turn: state should change');
    console.log('ok - apply_turn (legal)');

    const [illegalResp] = await writeAndRead(
      socket,
      reader,
      encodeApplyTurnRequest(stateAfterTurn, appliedTurn),
    );
    parseErrorResponse(illegalResp, 'illegal_turn');
    console.log('ok - apply_turn (obsolete turn -> illegal_turn)');

    socket.end();
  } finally {
    engine.kill();
  }
}

const timer = setTimeout(() => {
  console.error(`engine smoke test timed out after ${TIMEOUT_MS} ms`);
  process.exit(1);
}, TIMEOUT_MS);

main()
  .then(() => clearTimeout(timer))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
