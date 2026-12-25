import type { BoardSnapshot, UiCard, UiMove } from './uiTypes';
import { cardsEqual } from './cardEqual';

export function winnerSeat(snapshot: BoardSnapshot): number | null {
  return snapshot.winnerSeat;
}

export function canInteractAsViewer(snapshot: BoardSnapshot): boolean {
  return winnerSeat(snapshot) === null && snapshot.currentPlayerSeat === snapshot.viewerSeat;
}

export function uiMoveMatchesCard(move: UiMove, card: UiCard): boolean {
  if (move.kind === 'discard') {
    return cardsEqual(move.card, card);
  }
  return cardsEqual(move.card, card);
}

export function findLegalPlayOnPile(moves: UiMove[], card: UiCard, pileIndex: number): boolean {
  return moves.some(
    (m) => m.kind === 'playCard' && m.pileIndex === pileIndex && uiMoveMatchesCard(m, card),
  );
}

export function findLegalDiscardOnScratch(
  moves: UiMove[],
  card: UiCard,
  scratchIndex: number,
): boolean {
  return moves.some(
    (m) => m.kind === 'discard' && m.scratchIndex === scratchIndex && uiMoveMatchesCard(m, card),
  );
}
