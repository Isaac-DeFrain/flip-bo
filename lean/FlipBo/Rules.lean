import FlipBo.Rng

open Rng

structure Rules where
  maxPiles : Nat
  maxHandSize : Nat
  maxPlayerDeckSize : Nat
  maxCardNumber : Nat
  numPlayers : Nat
  cardDistribution : Nat → Nat
  maxPiles_pos : 0 < maxPiles
  maxCardNumber_pos : 0 < maxCardNumber
  maxPlayerDeckSize_pos : 0 < maxPlayerDeckSize
  numPlayers_pos : 0 < numPlayers
  cardDistribution_pos : ∀ n, 0 < cardDistribution n -- TODO

/-! # Production rules (engine / protos) -/

def stdRules : Rules :=
  let numPlayers := 2
  { maxPiles := 4
    maxHandSize := 5
    maxPlayerDeckSize := 25
    maxCardNumber := 12
    numPlayers
    cardDistribution := fun _ => numPlayers * 2
    maxPiles_pos := by decide
    maxCardNumber_pos := by decide
    maxPlayerDeckSize_pos := by decide
    numPlayers_pos := by decide
    cardDistribution_pos := fun _ => by decide
  }

/-! # Custom rules (validated at runtime, e.g. from `NewGame`) -/

/-- Same card distribution as `stdRules`; `none` unless every size is positive. -/
def Rules.ofSizes? (maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize : Nat) :
    Option Rules :=
  if h : 0 < maxCardNumber ∧ 0 < maxPiles ∧ 0 < maxHandSize ∧ 0 < numPlayers ∧ 0 < maxPlayerDeckSize then
    some
      { maxPiles
        maxHandSize
        maxPlayerDeckSize
        maxCardNumber
        numPlayers
        cardDistribution := fun _ => numPlayers * 2
        maxPiles_pos := h.2.1
        maxCardNumber_pos := h.1
        maxPlayerDeckSize_pos := h.2.2.2.2
        numPlayers_pos := h.2.2.2.1
        cardDistribution_pos := fun _ => by have := h.2.2.2.1; omega
      }
  else
    none
