import { Stage } from '@/components/Stage/Stage';
import { GameConfigMenu } from '@/components/GameConfigMenu/GameConfigMenu';

import { getNewGameDefaults } from '../actions';

export const instant = false;

export default async function NewGamePage() {
  const engineDefaults = await getNewGameDefaults();

  return (
    <Stage>
      <GameConfigMenu engineDefaults={engineDefaults} />
    </Stage>
  );
}
