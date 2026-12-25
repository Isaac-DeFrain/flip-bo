import { Stage } from '@/components/Stage/Stage';

import { getView } from '../actions';
import { GameBoardClient } from './GameBoardClient';

type GamePageProps = {
  params: Promise<{ id: string }>;
};

export const instant = false;

export default async function GamePage({ params }: GamePageProps) {
  const { id } = await params;
  const initialView = await getView(id);

  return (
    <Stage>
      <GameBoardClient gameId={id} initialView={initialView} />
    </Stage>
  );
}
