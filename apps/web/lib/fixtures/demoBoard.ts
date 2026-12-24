import type { BoardSnapshot } from '@/lib/uiTypes';

const c = (sign: 'pos' | 'neg', number: number) => ({ sign, number });

const demoDrawPile = Array.from({ length: 18 }, (_, index) =>
  c(index % 2 === 0 ? 'pos' : 'neg', (index % 12) + 1),
);

export const demoBoardSnapshot: BoardSnapshot = {
  viewerSeat: 1,
  currentPlayerSeat: 1,
  dialogText: "Player 1's turn. Play cards, then drag one to scratch to end turn.",
  topPlayer: {
    seat: 2,
    hand: {
      kind: 'visible',
      cards: [c('neg', 2), c('pos', 9), c('neg', 1), c('pos', 11), c('neg', 6)],
    },
    playerDeck: [c('neg', 4), c('pos', 2), c('neg', 9)],
    scratchPiles: [[c('neg', 5)], [], [], []],
    scratchSlotCount: 1,
  },
  bottomPlayer: {
    seat: 1,
    hand: {
      kind: 'visible',
      cards: [c('pos', 3), c('neg', 7), c('pos', 1), c('neg', 12), c('pos', 4)],
    },
    playerDeck: [c('pos', 5), c('neg', 1), c('pos', 8)],
    scratchPiles: [[], [], [], []],
    scratchSlotCount: 1,
  },
  playedPiles: [[c('pos', 2)], [c('neg', 8)], [c('pos', 6)], [c('neg', 11)]],
  drawPile: demoDrawPile,
  discard: [c('pos', 9), c('neg', 3), c('pos', 7)],
  rngSeed: 42,
};
