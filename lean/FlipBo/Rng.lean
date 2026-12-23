/-! # Seeded RNG (pure LCG; advances on each draw / shuffle). -/

structure Rng where
  state : UInt64
  deriving Repr, BEq

namespace Rng

def ofSeed (seed : Nat) : Rng :=
  let s := UInt64.ofNat seed
  { state := if s == 0 then 1 else s }

def step (rng : Rng) : Rng :=
  { state := rng.state * 6364136223846793005 + 1442695040888963407 }

/-- Uniform value in `0 … bound - 1` (requires `0 < bound`). -/
def nextNat (rng : Rng) (bound : Nat) (_hb : 0 < bound) : Nat × Rng :=
  let rng' := rng.step
  (rng'.state.toNat % bound, rng')

end Rng
