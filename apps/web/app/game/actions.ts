'use server';

import { applyMove, newGame } from '@flip-bo/engine-node';
import { notFound, redirect } from 'next/navigation';

import { getEngineSupervisor } from '@/lib/engine';
import { getStoredGame, setStoredGame, withGame, type StoredGame } from '@/lib/gameStore';
import { pickLegalMove, uiMoveFromProto, uiMoveToProto } from '@/lib/moveBridge';
import type { BoardSnapshot, UiMove } from '@/lib/uiTypes';
import { boardViewFromReply } from '@/lib/viewModel';

function replyFromStored(id: string): StoredGame {
  const stored = getStoredGame(id);
  if (!stored) {
    notFound();
  }
  return stored;
}

export async function startGame(): Promise<never> {
  const addr = await getEngineSupervisor().addr();
  const seed = BigInt(Date.now());
  const result = await newGame(addr, seed);

  if (!result.ok || !result.reply.state) {
    throw new Error(result.ok ? 'missing_state' : `${result.code}: ${result.message}`);
  }

  const id = crypto.randomUUID();
  setStoredGame(id, result.reply);
  redirect(`/game/${id}`);
}

export async function getView(gameId: string, viewerSeat: number): Promise<BoardSnapshot> {
  return boardViewFromReply(replyFromStored(gameId), viewerSeat);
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

    setStoredGame(gameId, result.reply);
    const view = boardViewFromReply(result.reply, viewerSeat);
    if (view.currentPlayerSeat !== view.viewerSeat && view.winnerSeat === null) {
      view.dialogText = `Player ${view.currentPlayerSeat}'s turn. Pass the device to continue.`;
    }
    return { view };
  });
}
