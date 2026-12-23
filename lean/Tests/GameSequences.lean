import FlipBo.Card
import FlipBo.Logic
import FlipBo.Rng

open FlipBo
open Card
open Game
open Rng
open Rules

namespace GameSequenceTests

def testRules : Rules :=
  { maxPiles := 2
    maxHandSize := 5
    maxCardNumber := 2
    numPlayers := 1
    maxPiles_pos := by decide
    maxCardNumber_pos := by decide
    numPlayers_pos := by decide
  }

abbrev Card := _root_.Card testRules
abbrev Player := Game.Player testRules.numPlayers
abbrev Play := Game.Play testRules
abbrev State := Game.State testRules 1
abbrev PileNumber := Game.PileNumber testRules

def validPlayOnPile (pile : List Card) (card : Card) : Bool :=
  Game.validPlayOnPile (rules := testRules) pile card

def legalPlay (st : State) (p : Play) : Bool :=
  Game.State.legalPlay (rules := testRules) (numPlayers := testRules.numPlayers) st p

def isLegalPlaySeq (st : State) (moves : List Play) : Bool :=
  Game.State.isLegalPlaySeq (rules := testRules) (numPlayers := testRules.numPlayers) st testRules.numPlayers_pos moves

def card₁ (sign : Sign) : Card :=
  { sign, number := ⟨0, by decide⟩ }

def card₂ (sign : Sign) : Card :=
  { sign, number := ⟨1, by decide⟩ }

def pile₀ : PileNumber := ⟨0, testRules.maxPiles_pos⟩
def pile₁ : PileNumber := ⟨1, by decide⟩

def player₀ : Player := ⟨0, testRules.numPlayers_pos⟩

def mkState (hand deck : List Card) (rng : Rng) : State :=
  { playedCards := Game.emptyPiles testRules
    remainingDeck := deck
    playerHand := fun _ => hand
    playerScratchPiles := fun _ => Game.emptyPiles testRules
    discardPile := []
    currentPlayer := player₀
    rng := rng }

def fillerDeck : List Card :=
  [card₂ .Pos, card₂ .Neg, card₁ .Pos, card₁ .Neg, card₂ .Pos]

example : validPlayOnPile [] (card₁ .Pos) = true := rfl
example : validPlayOnPile [] (card₂ .Pos) = false := rfl
example : validPlayOnPile [card₁ .Pos] (card₂ .Pos) = true := rfl
example : validPlayOnPile [card₁ .Pos] (card₂ .Neg) = false := rfl

def st₀ : State :=
  mkState [card₁ .Pos, card₁ .Neg] fillerDeck (Rng.ofSeed 7)

def validMoves : List Play :=
  [.playCard pile₀ (card₁ .Pos), .discard (card₁ .Neg)]

def invalidOpen : List Play :=
  [.playCard pile₀ (card₂ .Pos)]

def invalidCard : List Play :=
  [.playCard pile₀ (card₁ .Pos), .playCard pile₁ (card₁ .Pos)]

def stMax : State :=
  mkState [card₁ .Pos, card₂ .Pos, card₁ .Neg] fillerDeck (Rng.ofSeed 9)

def maxThenDiscard : List Play :=
  [.playCard pile₀ (card₁ .Pos), .playCard pile₀ (card₂ .Pos), .discard (card₁ .Neg)]

def runIO : IO Unit := do
  let tests : List (String × Bool) := [
    ("valid sequence", isLegalPlaySeq st₀ validMoves),
    ("invalid open on empty pile", !isLegalPlaySeq st₀ invalidOpen),
    ("card not in hand", !isLegalPlaySeq st₀ invalidCard),
    ("max card then discard", isLegalPlaySeq stMax maxThenDiscard),
    ("legalPlay rejects bad open", !legalPlay st₀ (.playCard pile₀ (card₂ .Pos))),
  ]
  let (successes, failures) := tests.partition (·.2)
  IO.println s!"--- Game sequence tests ---"
  successes.forM fun (name, _) => IO.println s!"PASS: {name}"
  failures.forM fun (name, _) => IO.eprintln s!"FAIL: {name}"
  IO.println s!"----------------------------"

  unless failures.isEmpty do
    throw (IO.userError s!"{failures.length} game sequence test(s) failed")
  IO.println s!"ok - {tests.length} game sequence tests passed"


end GameSequenceTests
