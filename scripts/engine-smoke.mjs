// Smoke test for the flip-bo-engine daemon: spawns it, sends several framed
// requests in a single TCP write on one connection, and checks each response.
// Usage: node scripts/engine-smoke.mjs  (build the engine first)

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 10_000;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engineBin =
  process.env.FLIP_BO_ENGINE ?? path.join(repoRoot, 'lean/.lake/build/bin/flip-bo-engine');

// Encoded flip_bo.engine.v1.Request / Response payloads.
const cases = [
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

function errorResponse(code, message) {
  const field = (num, s) =>
    Buffer.concat([Buffer.from([(num << 3) | 2, s.length]), Buffer.from(s)]);
  const body = Buffer.concat([field(1, code), field(2, message)]);
  return Buffer.concat([Buffer.from([(3 << 3) | 2, body.length]), body]);
}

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

async function readFrames(socket, count) {
  const frames = [];
  let buf = Buffer.alloc(0);
  for await (const chunk of socket) {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 4 && buf.length >= 4 + buf.readUInt32BE(0)) {
      const len = buf.readUInt32BE(0);
      frames.push(buf.subarray(4, 4 + len));
      buf = buf.subarray(4 + len);
    }
    if (frames.length >= count) {
      return frames;
    }
  }
  throw new Error(`connection closed after ${frames.length} of ${count} responses`);
}

async function main() {
  const { engine, port } = await startEngine();
  try {
    const socket = net.connect(port, '127.0.0.1');
    await once(socket, 'connect');
    socket.write(Buffer.concat(cases.map((c) => frame(c.request))));
    const responses = await readFrames(socket, cases.length);
    socket.end();

    cases.forEach((c, i) => {
      assert.deepEqual(responses[i], c.response, `${c.name}: unexpected response`);
      console.log(`ok - ${c.name}`);
    });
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
