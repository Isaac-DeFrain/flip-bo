'use server';

import { applyMove, fetchGameRules, newGame } from '@flip-bo/engine-node';
import { notFound, redirect } from 'next/navigation';

import type { GameConfig, ViewerSeat } from '@/lib/gameConfig';
import { rulesSnapshotEqual } from '@/lib/gameConfig';
import { getEngineSupervisor } from '@/lib/engine';
import { getStoredGame, setStoredGame, withGame, type StoredGame } from '@/lib/gameStore';
import { pickLegalMove } from '@/lib/gameUi';
import { uiMoveFromProto, uiMoveToProto } from '@/lib/moveBridge';
import type { BoardSnapshot, UiMove } from '@/lib/uiTypes';
import { boardViewFromReply } from '@/lib/viewModel';

export type StartGameConfigInput = {
  maxCardNumber: number;
  maxPiles: number;
  maxHandSize: number;
  maxPlayerDeckSize: number;
};

function viewerSeatFromState(currentPlayer: number): ViewerSeat {
  const seat = currentPlayer + 1;
  if (seat !== 1 && seat !== 2) {
    throw new Error(`Unexpected current player index: ${currentPlayer}`);
  }

  return seat;
}

function replyFromStored(id: string): StoredGame {
  const stored = getStoredGame(id);
  if (!stored) {
    notFound();
  }

  return stored;
}

export async function getNewGameDefaults(): Promise<GameConfig> {
  const addr = await getEngineSupervisor().addr();
  const rules = await fetchGameRules(addr);
  if (!rules) {
    throw new Error('Could not load rules from engine.');
  }

  return {
    maxCardNumber: rules.maxCardNumber,
    maxPiles: rules.maxPiles,
    maxHandSize: rules.maxHandSize,
    maxPlayerDeckSize: rules.maxPlayerDeckSize,
  };
}

export type StartGameActionState = {
  error?: string;
};

function parseStartGameConfig(formData: FormData): StartGameConfigInput {
  return {
    maxCardNumber: Number(formData.get('maxCardNumber')),
    maxPiles: Number(formData.get('maxPiles')),
    maxHandSize: Number(formData.get('maxHandSize')),
    maxPlayerDeckSize: Number(formData.get('maxPlayerDeckSize')),
  };
}

async function createGameFromConfig(
  input: StartGameConfigInput,
): Promise<{ error: string } | { id: string; viewerSeat: ViewerSeat }> {
  const addr = await getEngineSupervisor().addr();
  const engineRules = await fetchGameRules(addr);

  if (!engineRules) {
    return { error: 'Could not load rules from engine.' };
  }

  const configRules = {
    maxCardNumber: input.maxCardNumber,
    maxPiles: input.maxPiles,
    maxHandSize: input.maxHandSize,
    maxPlayerDeckSize: input.maxPlayerDeckSize,
  };

  const engineSnapshot = {
    maxCardNumber: engineRules.maxCardNumber,
    maxPiles: engineRules.maxPiles,
    maxHandSize: engineRules.maxHandSize,
    maxPlayerDeckSize: engineRules.maxPlayerDeckSize,
  };

  if (!rulesSnapshotEqual(configRules, engineSnapshot)) {
    return {
      error:
        'These rule values are not supported by the engine build yet. Restore engine defaults to play.',
    };
  }

  const seed = BigInt(Date.now());
  const result = await newGame(addr, seed);
  if (!result.ok || !result.reply.state) {
    return {
      error: result.ok ? 'missing_state' : `${result.code}: ${result.message}`,
    };
  }

  const id = crypto.randomUUID();
  const viewerSeat = viewerSeatFromState(result.reply.state.currentPlayer);

  setStoredGame(id, result.reply, viewerSeat);
  return { id, viewerSeat };
}

export async function startGameWithConfigAction(
  _previous: StartGameActionState,
  formData: FormData,
): Promise<StartGameActionState> {
  const created = await createGameFromConfig(parseStartGameConfig(formData));
  if ('error' in created) {
    return { error: created.error };
  }

  redirect(`/game/${created.id}`);
}

export async function startGameWithConfig(input: StartGameConfigInput): Promise<never> {
  const created = await createGameFromConfig(input);
  if ('error' in created) {
    throw new Error(created.error);
  }

  redirect(`/game/${created.id}`);
}

/** @deprecated Use game setup at `/game/new`. */
export async function startGame(): Promise<never> {
  const defaults = await getNewGameDefaults();
  return startGameWithConfig(defaults);
}

export async function getView(gameId: string, viewerSeat?: number): Promise<BoardSnapshot> {
  const stored = replyFromStored(gameId);
  const seat = viewerSeat ?? stored.viewerSeat;
  return boardViewFromReply(stored, seat);
}

export async function playMove(
  gameId: string,
  viewerSeat: number,
  candidate: UiMove,
): Promise<{ view: BoardSnapshot } | { error: string }> {
  return withGame(gameId, async () => {
    const stored = getStoredGame(gameId);
    if (!stored) {
      notFound();
    }

    const legalUi = stored.legalMoves
      .map((m) => uiMoveFromProto(m))
      .filter((m): m is UiMove => m !== null);
    const picked = pickLegalMove(legalUi, candidate);
    if (!picked) {
      return { error: 'That move is not legal right now.' };
    }

    const addr = await getEngineSupervisor().addr();
    const result = await applyMove(addr, stored.state, uiMoveToProto(picked));
    if (!result.ok) {
      return { error: result.message || result.code };
    }

    if (!result.reply.state) {
      return { error: 'Engine returned an empty state.' };
    }

    setStoredGame(gameId, result.reply, stored.viewerSeat);
    const view = boardViewFromReply(result.reply, viewerSeat);
    if (view.currentPlayerSeat !== view.viewerSeat && view.winnerSeat === null) {
      view.dialogText = `Player ${view.currentPlayerSeat}'s turn. Pass the device to continue.`;
    }

    return { view };
  });
}
