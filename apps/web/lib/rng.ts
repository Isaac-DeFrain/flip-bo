/** 32-bit LCG (same family as demo / Lean smoke). */
export function nextRngSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

export function randomBelow(seed: number, bound: number): [number, number] {
  if (bound <= 0) {
    return [0, seed];
  }
  let s = seed;
  s = nextRngSeed(s);
  return [s % bound, s];
}
