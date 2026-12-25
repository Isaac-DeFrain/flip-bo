/-! # Seeded RNG -/

class Rng (ρ : Type u) where
  ofSeed : Nat → ρ
  step : ρ → ρ
  nextNat : ρ → (bound : Nat) → 0 < bound → Nat × ρ

/-- State monad threading an RNG of type `ρ` -/
abbrev RngM (ρ : Type) := StateM ρ

namespace Rng

variable {ρ : Type} [Rng ρ]

/-- Monadic `nextNat`: uniform value in `0 … bound - 1` -/
def nextNatM (bound : Nat) (h : 0 < bound) : RngM ρ Nat :=
  modifyGet fun rng => nextNat rng bound h

end Rng

/-- pure linear congruential generator -/
structure Lcg where
  seed : Nat
  state : UInt64
deriving Repr, BEq

namespace Lcg

def ofSeed (seed : Nat) : Lcg :=
  let s := UInt64.ofNat seed
  { seed, state := if s == 0 then 1 else s }

def step (rng : Lcg) : Lcg :=
  { seed := rng.seed
    state := rng.state * 6364136223846793005 + 1442695040888963407 }

/-- Uniform value in `0 … bound - 1` (requires `0 < bound`) -/
def nextNat (rng : Lcg) (bound : Nat) (_ : 0 < bound) : Nat × Lcg :=
  let rng' := rng.step
  (rng'.state.toNat % bound, rng')

instance : Rng Lcg where
  ofSeed := ofSeed
  step := step
  nextNat := nextNat

end Lcg
