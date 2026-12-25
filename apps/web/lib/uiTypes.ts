export type UiCardSign = 'pos' | 'neg';

export type UiCard = {
  sign: UiCardSign;
  number: number;
};

export type UiHand = { kind: 'visible'; cards: UiCard[] } | { kind: 'hidden'; count: number };

export type UiMove =
  | { kind: 'discard'; scratchIndex: number; card: UiCard }
  | { kind: 'playCard'; pileIndex: number; card: UiCard };

export type PlayerRowState = {
  seat: number;
  hand: UiHand;
  playerDeck: { top?: UiCard; count: number };
  scratchPiles: UiCard[][];
  scratchSlotCount: number;
};

export type PilePublic = {
  count: number;
  top?: UiCard;
};

export type BoardSnapshot = {
  topPlayer: PlayerRowState;
  bottomPlayer: PlayerRowState;
  playedPiles: UiCard[][];
  drawCount: number;
  dialogText: string;
  currentPlayerSeat: number;
  viewerSeat: number;
  legalMoves: UiMove[];
  winnerSeat: number | null;
};
