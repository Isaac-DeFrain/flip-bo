import FlipBo.Card
import FlipBo.Game
import FlipBo.Rules
import FlipBo.Rng

open Card
open Game
open Rng
open Rules

namespace GameSequenceTests

def testRules : Rules :=
  { maxPiles := 2
    maxHandSize := 5
    maxPlayerDeckSize := 5
    maxCardNumber := 2
    numPlayers := 1
    cardDistribution := fun _ => 1
    maxPiles_pos := by decide
    maxCardNumber_pos := by decide
    maxPlayerDeckSize_pos := by decide
    numPlayers_pos := by decide
    cardDistribution_pos := fun _ => by decide
  }

abbrev Card := _root_.Card testRules
abbrev Player := Game.Player testRules.numPlayers
abbrev Move := Game.Move testRules
abbrev Turn := Game.Turn testRules
abbrev State := Game.State Lcg testRules
abbrev PileNumber := Game.PileNumber testRules

def validPlayOnPile (pile : List Card) (card : Card) : Bool :=
  Game.validPlayOnPile pile card

def legalMove (st : State) (m : Move) : Bool :=
  Game.State.legalMove st m

def legalMoves (st : State) : List Move :=
  Game.State.legalMoves st

def isLegalTurn (st : State) (turn : Turn) : Bool :=
  Game.State.isLegalTurn st turn

def runTurn (st : State) (turn : Turn) : Option State :=
  Game.State.runTurn st turn

def tablePile (st : State) (pile : PileNumber) : List Card :=
  Game.tablePile st.playedCards pile

def card₁ (sign : Sign) : Card :=
  { sign, number := ⟨0, by decide⟩ }

def card₂ (sign : Sign) : Card :=
  { sign, number := ⟨1, by decide⟩ }

def pile₀ : PileNumber := ⟨0, by decide⟩
def pile₁ : PileNumber := ⟨1, by decide⟩

def player₀ : Player := ⟨0, by decide⟩

def mkState (hand remaining playerDeck : List Card) (rng : Lcg) : State :=
  { playedCards := Game.emptyPiles testRules
    drawPile := remaining
    playerHand := fun _ => hand
    playerDeck := fun _ => playerDeck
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
example : validPlayOnPile [card₁ .Pos] (card₁ .Neg) = true := rfl
example : validPlayOnPile [] (card₂ .Neg) = true := rfl
example : validPlayOnPile [] (card₁ .Neg) = false := rfl
example : validPlayOnPile [card₂ .Neg] (card₁ .Neg) = true := rfl
example : validPlayOnPile [card₂ .Neg] (card₂ .Pos) = true := rfl
example : validPlayOnPile [card₂ .Neg] (card₁ .Pos) = false := rfl

def st₀ : State :=
  mkState [card₁ .Pos, card₁ .Neg] fillerDeck fillerDeck (Lcg.ofSeed 7)

#guard legalMoves st₀ |>.all (legalMove st₀ ·)
#guard (legalMoves st₀).contains (.playCard pile₀ (card₁ .Pos))
#guard (legalMoves st₀).contains (.discard pile₀ (card₁ .Neg))
#guard !(legalMoves st₀).contains (.playCard pile₀ (card₂ .Pos))

def validTurn : Turn :=
  [.playCard pile₀ (card₁ .Pos), .discard pile₀ (card₁ .Neg)]

def invalidOpen : Turn :=
  [.playCard pile₀ (card₂ .Pos)]

def invalidCard : Turn :=
  [.playCard pile₀ (card₁ .Pos), .playCard pile₁ (card₁ .Pos)]

def stMax : State :=
  mkState [card₁ .Pos, card₂ .Pos, card₁ .Neg] fillerDeck fillerDeck (Lcg.ofSeed 9)

/-- Player deck top `Pos`, hidden `Neg` below (`pileTop` = head); only top is playable without the hand. -/
def stDeckTopOnly : State :=
  mkState [] fillerDeck [card₁ .Pos, card₁ .Neg] (Lcg.ofSeed 1)

#guard (legalMoves stDeckTopOnly).contains (.playCard pile₀ (card₁ .Pos))
#guard !(legalMoves stDeckTopOnly).contains (.playCard pile₀ (card₁ .Neg))
#guard !(legalMoves stDeckTopOnly).contains (.discard pile₀ (card₁ .Pos))

def emptyScratch := Game.emptyPiles testRules

#guard legalPlayCardFrom [] [card₁ .Pos, card₁ .Neg] emptyScratch [] (card₁ .Pos)
#guard !legalPlayCardFrom [] [card₁ .Pos, card₁ .Neg] emptyScratch [] (card₁ .Neg)
#guard legalPlayCardFrom [card₁ .Pos] [] emptyScratch [] (card₁ .Pos)

def scratchWithTop : Vector (List Card) testRules.maxPiles :=
  Game.emptyPiles testRules |>.set pile₀ [card₁ .Pos, card₁ .Neg]

def stScratchTopOnly : State :=
  { mkState [] fillerDeck fillerDeck (Lcg.ofSeed 2) with
    playerScratchPiles := fun _ => scratchWithTop }

#guard (legalMoves stScratchTopOnly).contains (.playCard pile₀ (card₁ .Pos))
#guard !(legalMoves stScratchTopOnly).contains (.playCard pile₀ (card₁ .Neg))
#guard (legalMoves stScratchTopOnly).contains (.discard pile₀ (card₁ .Pos))
#guard (legalMoves stScratchTopOnly).contains (.discard pile₁ (card₁ .Pos))

def maxThenDiscard : Turn :=
  [.playCard pile₀ (card₁ .Pos), .playCard pile₀ (card₂ .Pos), .discard pile₀ (card₁ .Neg)]

def capTurn : Turn :=
  [.playCard pile₀ (card₁ .Pos), .playCard pile₀ (card₂ .Pos)]

def pilesAtCap : Vector (List Card) testRules.maxPiles :=
  Game.emptyPiles testRules |>.set pile₀ [card₁ .Pos]

def afterCapPlayPos :=
  Game.afterTablePlay pilesAtCap [] pile₀ (card₂ .Pos)

def pilesAtCapNeg : Vector (List Card) testRules.maxPiles :=
  Game.emptyPiles testRules |>.set pile₀ [card₂ .Neg]

def afterCapPlayNeg :=
  Game.afterTablePlay pilesAtCapNeg [] pile₀ (card₁ .Neg)

def afterOpenNegMax :=
  Game.afterTablePlay (Game.emptyPiles testRules) [] pile₀ (card₂ .Neg)

#guard Game.tablePile (rules := testRules) afterCapPlayPos.1 pile₀ == []
#guard afterCapPlayPos.2 == [card₂ .Pos, card₁ .Pos]
#guard Game.tablePile (rules := testRules) afterCapPlayNeg.1 pile₀ == []
#guard afterCapPlayNeg.2 == [card₁ .Neg, card₂ .Neg]
#guard Game.tablePile (rules := testRules) afterOpenNegMax.1 pile₀ == [card₂ .Neg]
#guard afterOpenNegMax.2 == []

def stNegRun : State :=
  mkState [card₂ .Neg, card₁ .Neg, card₁ .Pos] fillerDeck fillerDeck (Lcg.ofSeed 5)

def negRunTurn : Turn :=
  [.playCard pile₀ (card₂ .Neg), .playCard pile₀ (card₁ .Neg), .discard pile₀ (card₁ .Pos)]

#guard match runTurn stNegRun negRunTurn with
  | some st =>
    tablePile st pile₀ == [] &&
      st.discardPile == [card₁ .Neg, card₂ .Neg]
  | none => false

#guard match runTurn stMax capTurn with
  | some st =>
    tablePile st pile₀ == [] &&
      st.discardPile == [card₂ .Pos, card₁ .Pos]
  | none => false

#guard match Game.takePlayerCard (rules := testRules) [card₁ .Pos] [card₁ .Pos, card₁ .Neg] emptyScratch (card₁ .Pos) with
  | some (hand, deck, _) => hand == [card₁ .Pos] && deck == [card₁ .Neg]
  | none => false

#guard match Game.takePlayerCard (rules := testRules) [] [] scratchWithTop (card₁ .Pos) with
  | some (hand, deck, scratch) =>
    hand == [] && deck == [] && scratch.get pile₀ == [card₁ .Neg]
  | none => false

def stReshuffleDiscard : State :=
  { playedCards := Game.emptyPiles testRules
    drawPile := []
    playerHand := fun _ => []
    playerDeck := fun _ => []
    playerScratchPiles := fun _ => Game.emptyPiles testRules
    discardPile := [card₁ .Pos, card₁ .Neg, card₂ .Pos]
    currentPlayer := player₀
    rng := Lcg.ofSeed 99 }

def afterReshuffleTopUp :=
  Game.State.topUpHand stReshuffleDiscard player₀

#guard afterReshuffleTopUp.discardPile == []
#guard afterReshuffleTopUp.drawPile == []
#guard (afterReshuffleTopUp.playerHand player₀).length == 3

def stWithWinner : State :=
  { mkState [card₁ .Pos] [] [] (Lcg.ofSeed 0) with
    playerDeck := fun _ => [] }

#guard State.winner? stWithWinner |>.isSome
#guard (legalMoves stWithWinner).isEmpty

def stPerspective : State :=
  mkState [card₁ .Pos, card₁ .Neg] fillerDeck [card₁ .Pos, card₁ .Neg] (Lcg.ofSeed 3)

def pers₀ := Game.State.perspective stPerspective player₀

#guard pers₀.myHand == [card₁ .Pos, card₁ .Neg]
#guard (pers₀.publicByPlayer player₀).deckCardCount == 2
#guard (pers₀.publicByPlayer player₀).deckTop == some (card₁ .Pos)

def countCards (st : State) : Nat :=
  st.drawPile.length + st.discardPile.length +
    (List.finRange testRules.numPlayers).foldl (fun n p =>
      n + (st.playerHand p).length + (st.playerDeck p).length) 0

def newSt : State := Game.newGame testRules 42

#guard newSt.discardPile == []
#guard newSt.drawPile.length == 2
#guard (newSt.playerHand player₀).length == testRules.maxHandSize
#guard (newSt.playerDeck player₀).length == testRules.maxPlayerDeckSize
#guard countCards newSt == (Game.fullDeck testRules).length
#guard (newSt.playerScratchPiles player₀).get pile₀ == []

def runIO : IO Unit := do
  let tests : List (String × Bool) := [
    ("valid turn", isLegalTurn st₀ validTurn),
    ("invalid open on empty pile", !isLegalTurn st₀ invalidOpen),
    ("card not in hand", !isLegalTurn st₀ invalidCard),
    ("max card then discard", isLegalTurn stMax maxThenDiscard),
    ("negative run opens at max and clears at one", isLegalTurn stNegRun negRunTurn),
    ("negative one cannot open pile", !legalMove stNegRun (.playCard pile₀ (card₁ .Neg))),
    ("legalMove rejects bad open", !legalMove st₀ (.playCard pile₀ (card₂ .Pos))),
    ("player deck top playable", legalMove stDeckTopOnly (.playCard pile₀ (card₁ .Pos))),
    ("hidden player deck card rejected", !legalMove stDeckTopOnly (.playCard pile₀ (card₁ .Neg))),
    ("deck top not discardable", !legalMove stDeckTopOnly (.discard pile₀ (card₁ .Pos))),
    ("scratch pile top playable", legalMove stScratchTopOnly (.playCard pile₀ (card₁ .Pos))),
    ("buried scratch card rejected", !legalMove stScratchTopOnly (.playCard pile₀ (card₁ .Neg))),
  ]

  let (successes, failures) := tests.partition (·.2)
  IO.println s!"--- Game sequence tests ---"
  successes.forM fun (name, _) => IO.println s!"[PASS] {name}"
  failures.forM fun (name, _) => IO.eprintln s!"[FAIL] {name}"

  unless failures.isEmpty do
    throw (IO.userError s!"{failures.length} game sequence test(s) failed")
  IO.println s!"ok - game sequence tests passed"

end GameSequenceTests
