import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const pressStart2p = await readFile(
  join(process.cwd(), 'app/fonts/PressStart2P-Regular.ttf'),
);

export const pressStartFontDef = {
  name: 'Press Start 2P',
  data: pressStart2p,
  style: 'normal' as const,
  weight: 400 as const,
};
