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
