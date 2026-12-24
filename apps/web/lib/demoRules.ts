/** Demo uses production pile cap (`FlipBo.Rules.stdRules`). */
export const DEMO_MAX_CARD_NUMBER = 12;

export const DEMO_MAX_PILES = 4;

export const DEMO_MAX_HAND_SIZE = 5;

export function nextPlayerSeat(current: number, seats: readonly [number, number]): number {
  return current === seats[0] ? seats[1] : seats[0];
}

export function gameSeats(snapshot: {
  topPlayer: { seat: number };
  bottomPlayer: { seat: number };
}): [number, number] {
  return [snapshot.bottomPlayer.seat, snapshot.topPlayer.seat];
}
