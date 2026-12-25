import type { GameStateReply } from '@flip-bo/engine-node/engine_pb';
import type { GameState, Move } from '@flip-bo/engine-node/rules_pb';

import type { ViewerSeat } from './gameConfig';

export type StoredGame = {
  state: GameState;
  legalMoves: Move[];
  winner?: number;
  viewerSeat: ViewerSeat;
};

const globalForGames = globalThis as typeof globalThis & {
  flipBoGames?: Map<string, StoredGame>;
  flipBoGameChains?: Map<string, Promise<unknown>>;
};

function games(): Map<string, StoredGame> {
  if (!globalForGames.flipBoGames) {
    globalForGames.flipBoGames = new Map();
  }

  return globalForGames.flipBoGames;
}

function chains(): Map<string, Promise<unknown>> {
  if (!globalForGames.flipBoGameChains) {
    globalForGames.flipBoGameChains = new Map();
  }

  return globalForGames.flipBoGameChains;
}

export function getStoredGame(id: string): StoredGame | undefined {
  return games().get(id);
}

export function setStoredGame(id: string, reply: GameStateReply, viewerSeat: ViewerSeat = 1): void {
  if (!reply.state) {
    throw new Error('GameStateReply missing state');
  }

  games().set(id, {
    state: reply.state,
    legalMoves: reply.legalMoves,
    winner: reply.winner,
    viewerSeat,
  });
}

export function withGame<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains().get(id) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  chains().set(
    id,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );

  return run;
}
