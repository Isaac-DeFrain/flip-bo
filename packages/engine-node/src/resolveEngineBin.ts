import fs from 'node:fs';
import path from 'node:path';

import { repoRoot } from './repoRoot.js';

const defaultEngineBin = path.join(repoRoot, 'lean/.lake/build/bin/flip-bo-engine');

/** Path to `flip-bo-engine` (`FLIP_BO_ENGINE` or Lake build output). */
export function resolveEngineBin(): string {
  return process.env.FLIP_BO_ENGINE ?? defaultEngineBin;
}

export function engineBinExists(bin = resolveEngineBin()): boolean {
  try {
    fs.accessSync(bin, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
