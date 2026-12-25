import type { BoardSnapshot, UiMove } from './uiTypes';
import { cardsEqual } from './cardEqual';

export function winnerSeat(snapshot: BoardSnapshot): number | null {
  return snapshot.winnerSeat;
}

export function canInteractAsViewer(snapshot: BoardSnapshot): boolean {
  return winnerSeat(snapshot) === null && snapshot.currentPlayerSeat === snapshot.viewerSeat;
}

export function pickLegalMove(legalMoves: UiMove[], candidate: UiMove): UiMove | null {
  return (
    legalMoves.find((m) => {
      if (m.kind !== candidate.kind || !cardsEqual(m.card, candidate.card)) {
        return false;
      }

      if (m.kind === 'discard' && candidate.kind === 'discard') {
        return Number(m.scratchIndex) === Number(candidate.scratchIndex);
      }

      if (m.kind === 'playCard' && candidate.kind === 'playCard') {
        return Number(m.pileIndex) === Number(candidate.pileIndex);
      }

      return false;
    }) ?? null
  );
}
