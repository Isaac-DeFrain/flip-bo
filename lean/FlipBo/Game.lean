import FlipBo.Card
import FlipBo.Rules
import FlipBo.Rng

namespace Game

open Rng

abbrev Player (numPlayers : Nat) := Fin numPlayers

instance {numPlayers : Nat} : BEq (Player numPlayers) :=
  inferInstance

abbrev PileNumber (rules : Rules) := Fin rules.maxPiles

inductive Play (rules : Rules) where
  | discard (card : Card rules)
  | playCard (pile : PileNumber rules) (card : Card rules)
deriving Repr, DecidableEq

structure State (rules : Rules) (numPlayers : Nat) where
  playedCards : Vector (List (Card rules)) rules.maxPiles
  remainingDeck : List (Card rules)
  playerHand : Player numPlayers → List (Card rules)
  playerScratchPiles : Player numPlayers → Vector (List (Card rules)) rules.maxPiles
  discardPile : List (Card rules)
  currentPlayer : Player numPlayers
  rng : Rng

def pileTop {rules} (pile : List (Card rules)) : Option (Card rules) :=
  pile.getLast?

def validPlayOnPile {rules} (pile : List (Card rules)) (card : Card rules) : Bool :=
  match pileTop pile with
  | none => card.natNumber == 1
  | some top =>
    (card.sign == top.sign && card.natNumber == top.natNumber + 1) ||
      (card.sign == top.sign.opposite && card.natNumber == top.natNumber)

def handContains {rules} (hand : List (Card rules)) (card : Card rules) : Bool :=
  hand.any (· == card)

def removeCardFromHand {rules} (hand : List (Card rules)) (card : Card rules) : Option (List (Card rules)) := do
  let i ← hand.findIdx? (· == card)
  return hand.eraseIdx i

def firstPile (rules : Rules) : Fin rules.maxPiles :=
  ⟨0, rules.maxPiles_pos⟩

def emptyPiles (rules : Rules) : Vector (List (Card rules)) rules.maxPiles :=
  Vector.ofFn fun _ => []

def scratchPile {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) : List (Card rules) :=
  stacks.get (firstPile rules)

def setScratchPile {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) (cards : List (Card rules)) :
    Vector (List (Card rules)) rules.maxPiles :=
  stacks.set (firstPile rules) cards

def tablePile {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) (pile : Fin rules.maxPiles) :
    List (Card rules) :=
  stacks.get pile

def pushTableCard {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) (pile : Fin rules.maxPiles)
    (card : Card rules) : Vector (List (Card rules)) rules.maxPiles :=
  stacks.set pile (stacks.get pile ++ [card])

def afterTablePlay {rules} (stacks : Vector (List (Card rules)) rules.maxPiles)
    (globalDiscard : List (Card rules)) (pile : Fin rules.maxPiles) (card : Card rules) :
    Vector (List (Card rules)) rules.maxPiles × List (Card rules) :=
  let stacks' := pushTableCard stacks pile card
  if card.natNumber == rules.maxCardNumber then
    (stacks'.set pile [], globalDiscard ++ stacks'.get pile)
  else
    (stacks', globalDiscard)

def nextPlayer {numPlayers : Nat} (p : Fin numPlayers) (h : 0 < numPlayers) : Fin numPlayers :=
  ⟨(p.val + 1) % numPlayers, Nat.mod_lt _ h⟩

def listInsertAt {rules} (xs : List (Card rules)) (idx : Nat) (c : Card rules) : List (Card rules) :=
  match xs, idx with
  | [], _ => [c]
  | _, 0 => c :: xs
  | x :: xs', n + 1 => x :: listInsertAt xs' n c

def shuffleCards {rules} (cards : List (Card rules)) (rng : Rng) : List (Card rules) × Rng :=
  cards.foldl (fun acc c =>
    let (deck, rng) := acc
    let (slot, rng') :=
      if deck.isEmpty then (0, rng)
      else
        let (n, rng'') := Rng.nextNat rng (deck.length + 1) (by omega)
        (n, rng'')
    (listInsertAt deck slot c, rng')) ([], rng)

partial def drawToMaxHand {rules} (hand deck discard : List (Card rules)) (rng : Rng) :
    List (Card rules) × List (Card rules) × List (Card rules) × Rng :=
  if hand.length >= rules.maxHandSize then
    (hand, deck, discard, rng)
  else
    match deck with
    | c :: deck' => drawToMaxHand (c :: hand) deck' discard rng
    | [] =>
      match discard with
      | [] => (hand, [], [], rng)
      | _ =>
        let (shuffled, rng') := shuffleCards discard rng
        drawToMaxHand hand shuffled [] rng'

def State.topUpHand {rules numPlayers} (st : State rules numPlayers) (player : Player numPlayers) :
    State rules numPlayers :=
  let (hand', deck', discard', rng') :=
    drawToMaxHand (st.playerHand player) st.remainingDeck st.discardPile st.rng
  { st with
    playerHand := fun pl => if pl == player then hand' else st.playerHand pl
    remainingDeck := deck'
    discardPile := discard'
    rng := rng'
  }

def State.beginTurn {rules numPlayers} (st : State rules numPlayers) : State rules numPlayers :=
  st.topUpHand st.currentPlayer

def State.legalPlay {rules numPlayers} (st : State rules numPlayers) (p : Play rules) : Bool :=
  match p with
  | .discard card =>
    handContains (st.playerHand st.currentPlayer) card
  | .playCard pile card =>
    handContains (st.playerHand st.currentPlayer) card &&
      validPlayOnPile (tablePile st.playedCards pile) card

def State.play {rules numPlayers} (st : State rules numPlayers) (p : Play rules)
    (hplayers : 0 < numPlayers) : Option (State rules numPlayers) :=
  if !st.legalPlay p then none
  else
    match p with
    | .discard card => do
      let hand' ← removeCardFromHand (st.playerHand st.currentPlayer) card
      let scratch := st.playerScratchPiles st.currentPlayer
      let scratch' := setScratchPile scratch (scratchPile scratch ++ [card])
      let next := nextPlayer st.currentPlayer hplayers
      let afterDiscard : State rules numPlayers := {
        playedCards := st.playedCards
        remainingDeck := st.remainingDeck
        playerHand := fun pl =>
          if pl == st.currentPlayer then hand' else st.playerHand pl
        playerScratchPiles := fun pl =>
          if pl == st.currentPlayer then scratch' else st.playerScratchPiles pl
        discardPile := st.discardPile
        currentPlayer := next
        rng := st.rng
      }
      some (State.beginTurn afterDiscard)
    | .playCard pile card => do
      let hand' ← removeCardFromHand (st.playerHand st.currentPlayer) card
      let (played', discard') := afterTablePlay st.playedCards st.discardPile pile card
      let afterPlay : State rules numPlayers := {
        playedCards := played'
        remainingDeck := st.remainingDeck
        playerHand := fun pl =>
          if pl == st.currentPlayer then hand' else st.playerHand pl
        playerScratchPiles := st.playerScratchPiles
        discardPile := discard'
        currentPlayer := st.currentPlayer
        rng := st.rng
      }
      some (if hand'.isEmpty then State.beginTurn afterPlay else afterPlay)

structure LegalStep (rules : Rules) (numPlayers : Nat) (stBefore : State rules numPlayers) where
  move : Play rules
  stAfter : State rules numPlayers
  hn : 0 < numPlayers
  legal : stBefore.legalPlay move = true
  applied : State.play stBefore move hn = some stAfter

inductive LegalTrace (rules : Rules) (numPlayers : Nat) : State rules numPlayers → Type
  | stop (st₀ : State rules numPlayers) : LegalTrace rules numPlayers st₀
  | step {st} (s : LegalStep rules numPlayers st) (rest : LegalTrace rules numPlayers s.stAfter) :
      LegalTrace rules numPlayers st

def LegalTrace.plays {rules numPlayers st} : LegalTrace rules numPlayers st → List (Play rules)
  | .stop _ => []
  | .step s rest => s.move :: plays rest

def LegalTrace.finalState {rules numPlayers st} : LegalTrace rules numPlayers st → State rules numPlayers
  | .stop st' => st'
  | .step _ rest => finalState rest

partial def State.runPlays {rules numPlayers} (st : State rules numPlayers) (hn : 0 < numPlayers)
    (moves : List (Play rules)) : Option (State rules numPlayers) :=
  match moves with
  | [] => some st
  | p :: rest =>
    if !st.legalPlay p then none
    else match st.play p hn with
      | none => none
      | some st' => st'.runPlays hn rest

def State.isLegalPlaySeq {rules numPlayers} (st : State rules numPlayers) (hn : 0 < numPlayers)
    (moves : List (Play rules)) : Bool :=
  (st.runPlays hn moves).isSome

end Game
