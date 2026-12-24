import type { BoardSnapshot } from '@/lib/uiTypes';

const c = (sign: 'pos' | 'neg', number: number) => ({ sign, number });

export const demoBoardSnapshot: BoardSnapshot = {
  viewerSeat: 1,
  currentPlayerSeat: 1,
  dialogText: "Player 1's turn. Drag a card onto a legal pile.",
  topPlayer: {
    seat: 2,
    hand: { kind: 'hidden', count: 5 },
    scratchPiles: [[c('neg', 5)]],
  },
  bottomPlayer: {
    seat: 1,
    hand: {
      kind: 'visible',
      cards: [c('pos', 3), c('neg', 7), c('pos', 1), c('neg', 12), c('pos', 4)],
    },
    scratchPiles: [[]],
  },
  playedPiles: [[c('pos', 2)], [c('neg', 8)], [c('pos', 6)], [c('neg', 11)]],
  deck: { count: 18 },
  discard: { count: 3, top: c('pos', 9) },
};
