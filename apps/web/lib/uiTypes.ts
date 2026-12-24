export type UiCardSign = 'pos' | 'neg';

export type UiCard = {
  sign: UiCardSign;
  number: number;
};

export type UiHand = { kind: 'visible'; cards: UiCard[] } | { kind: 'hidden'; count: number };

export type PlayerRowState = {
  seat: number;
  hand: UiHand;
  scratchPiles: UiCard[][];
};

export type PilePublic = {
  count: number;
  top?: UiCard;
};

export type BoardSnapshot = {
  topPlayer: PlayerRowState;
  bottomPlayer: PlayerRowState;
  playedPiles: UiCard[][];
  deck: PilePublic;
  discard: PilePublic;
  dialogText: string;
  currentPlayerSeat: number;
  viewerSeat: number;
};
