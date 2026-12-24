import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Monorepo root (`flip-bo/`). */
export const repoRoot = path.resolve(packageRoot, '../..');
