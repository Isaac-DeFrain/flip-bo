export type UiCardSign = 'pos' | 'neg';

export type UiCard = {
  sign: UiCardSign;
  number: number;
};

export type UiHand = { kind: 'visible'; cards: UiCard[] } | { kind: 'hidden'; count: number };

export type PlayerRowState = {
  seat: number;
  hand: UiHand;
  /** Face-down queue; only `playerDeck[0]` is public (matches Lean). */
  playerDeck: UiCard[];
  /** Up to `maxPiles` stacks; index `0` is the first scratch pile. */
  scratchPiles: UiCard[][];
  /** How many scratch slots are shown (1 … maxPiles). */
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
  /** Shared draw pile (faces hidden in UI). */
  drawPile: UiCard[];
  /** Global discard (authoritative state; not shown in UI). */
  discard: UiCard[];
  /** RNG step for reshuffling discard into draw. */
  rngSeed: number;
  dialogText: string;
  currentPlayerSeat: number;
  viewerSeat: number;
};
