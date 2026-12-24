// Smoke test for the flip-bo-engine daemon.
// Usage: node --import tsx scripts/engine-smoke.mjs  (build the engine first)

import { runEngineSmoke, startEngine } from '@flip-bo/engine-node';

const TIMEOUT_MS = 10_000;

const timer = setTimeout(() => {
  console.error(`engine smoke test timed out after ${TIMEOUT_MS} ms`);
  process.exit(1);
}, TIMEOUT_MS);

const engine = await startEngine({ ping: false });
try {
  const { lines } = await runEngineSmoke(engine);
  for (const line of lines) {
    console.log(line);
  }
} finally {
  engine.stop();
}

clearTimeout(timer);
