import { engineBinExists, resolveEngineBin } from './src/resolveEngineBin.js';
import { startEngine } from './src/startEngine.js';

export default async function globalSetup() {
  if (!engineBinExists()) {
    throw new Error(
      `vitest engine setup: missing ${resolveEngineBin()} — run pnpm build:lean before engine-node tests`,
    );
  }
  const engine = await startEngine();
  process.env.FLIP_BO_ENGINE_ADDR = engine.addr;
  return () => {
    engine.stop();
  };
}
