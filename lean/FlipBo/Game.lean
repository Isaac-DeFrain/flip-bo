import FlipBo.Card
import FlipBo.Rules
import FlipBo.Rng

namespace Game

open Rng

abbrev Player (numPlayers : Nat) := Fin numPlayers

instance {numPlayers : Nat} : BEq (Player numPlayers) :=
  inferInstance

abbrev PileNumber (rules : Rules) := Fin rules.maxPiles

inductive Move (rules : Rules) where
  | discard (scratchPile : PileNumber rules) (card : Card rules)
  | playCard (pile : PileNumber rules) (card : Card rules)
deriving Repr, DecidableEq

abbrev Turn (rules : Rules) := List (Move rules)

/-! Authoritative `State` holds secrets (`drawPile`, full `playerHand` for every seat, hidden
    `playerDeck` tails). Use `Perspective` for what a seated player may see.

    **Draw / discard:** `topUpHand` draws only from `drawPile`. When `drawPile` is empty, the
    `discardPile` is shuffled once and becomes the new `drawPile`; only then do discards re-enter play.
    `drawPile` cards are invisible until they arrive in the viewer's `myHand`.

    **Visibility (`Perspective`):** the viewer sees all of their own hand; for every seat, the deck
    top, total deck count, and full scratch piles; plus table piles. No other hands, no draw pile.

    **Move:** table plays use hand, top of `playerDeck` (list head), or top of any scratch pile; discard-to-scratch targets a
    scratch pile index, spending from hand or scratch top only (not deck).
    Win when `playerDeck` is empty. A **turn** is a legal sequence of moves for the current seat
    (ends on discard or when no moves remain). -/
structure State (ρ : Type u) [Rng ρ] (rules : Rules) where
  playedCards : Vector (List (Card rules)) rules.maxPiles
  /-- Face-down shared draw pile (not included in `Perspective`). -/
  drawPile : List (Card rules)
  playerHand : Player rules.numPlayers → List (Card rules)
  /-- Per-player queue to empty; top = list head; only the top may be played. -/
  playerDeck : Player rules.numPlayers → List (Card rules)
  playerScratchPiles : Player rules.numPlayers → Vector (List (Card rules)) rules.maxPiles
  discardPile : List (Card rules)
  currentPlayer : Player rules.numPlayers
  rng : ρ

def pileTop {rules} (pile : List (Card rules)) : Option (Card rules) :=
  pile.head?

def playerDeckTop {rules} (deck : List (Card rules)) : Option (Card rules) :=
  pileTop deck

/-- Information every player may see about one seat. -/
structure PlayerPublicInfo (rules : Rules) where
  deckTop : Option (Card rules)
  deckCardCount : Nat
  scratchPiles : Vector (List (Card rules)) rules.maxPiles

/-- What one seated player is allowed to see (no `drawPile` / other hands). -/
structure Perspective (rules : Rules) where
  myHand : List (Card rules)
  publicByPlayer : Player rules.numPlayers → PlayerPublicInfo rules
  playedCards : Vector (List (Card rules)) rules.maxPiles
  currentPlayer : Player rules.numPlayers

/-- Viewer-only slice (same fields as one seat's public info plus private hand). -/
structure PlayerView (rules : Rules) where
  myHand : List (Card rules)
  deckTop : Option (Card rules)
  deckCardCount : Nat
  scratchPiles : Vector (List (Card rules)) rules.maxPiles

namespace State

def playerPublicInfo {rules ρ} [Rng ρ] (st : Game.State ρ rules)
    (player : Player rules.numPlayers) : PlayerPublicInfo rules :=
  let deck := st.playerDeck player
  { deckTop := playerDeckTop deck
    deckCardCount := deck.length
    scratchPiles := st.playerScratchPiles player }

def perspective {rules ρ} [Rng ρ] (st : Game.State ρ rules)
    (viewer : Player rules.numPlayers) : Perspective rules :=
  { myHand := st.playerHand viewer
    publicByPlayer := (playerPublicInfo st ·)
    playedCards := st.playedCards
    currentPlayer := st.currentPlayer }

def playerView {rules ρ} [Rng ρ] (st : Game.State ρ rules) (viewer : Player rules.numPlayers) :
    PlayerView rules :=
  let pub := playerPublicInfo st viewer
  { myHand := st.playerHand viewer
    deckTop := pub.deckTop
    deckCardCount := pub.deckCardCount
    scratchPiles := pub.scratchPiles }

def hasWon {rules ρ} [Rng ρ] (st : Game.State ρ rules) (player : Player rules.numPlayers) :
    Bool :=
  (st.playerDeck player).isEmpty

end State

/-- Table pile (`playedCards` stack): empty piles accept only `1`; otherwise same-sign `+1` or opposite-sign same value. -/
def validPlayOnPile {rules} (pile : List (Card rules)) (card : Card rules) : Bool :=
  match pileTop pile with
  | none => card.natNumber == 1
  | some top =>
    (card.sign == top.sign && card.natNumber == top.natNumber + 1) ||
      (card.sign == top.sign.opposite && card.natNumber == top.natNumber)

/-! Spend a card from the current seat's hand, deck top, or a scratch pile top onto `playedCards`. -/

def handContains {rules} (hand : List (Card rules)) (card : Card rules) : Bool :=
  hand.any (· == card)

def removeCardFromHand {rules} (hand : List (Card rules)) (card : Card rules) : Option (List (Card rules)) := do
  let i ← hand.findIdx? (· == card)
  return hand.eraseIdx i

/-- `card` is the list head of some scratch pile (only tops are spendable). -/
def scratchExposesCard {rules} (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) : Bool :=
  (List.finRange rules.maxPiles).any fun pile =>
    match pileTop (scratch.get pile) with
    | some top => top == card
    | none => false

def findScratchPileWithTop {rules} (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) :
    Option (PileNumber rules) :=
  (List.finRange rules.maxPiles).find? fun pile =>
    match pileTop (scratch.get pile) with
    | some top => top == card
    | none => false

def popScratchTop {rules} (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) :
    Option (Vector (List (Card rules)) rules.maxPiles) := do
  let pile ← findScratchPileWithTop scratch card
  return scratch.set pile (scratch.get pile).tail

/-- Card is in hand, deck top, or top of some scratch pile. -/
def playerCanUseCard {rules} (hand deck : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) : Bool :=
  handContains hand card ||
    (playerDeckTop deck |>.map (· == card) |>.getD false) ||
    scratchExposesCard scratch card

/-- Discard-to-scratch: hand or scratch top (not deck top). -/
def playerCanDiscardCard {rules} (hand : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) : Bool :=
  handContains hand card || scratchExposesCard scratch card

def legalPlayCardFrom {rules} (hand deck : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) (pile : List (Card rules))
    (card : Card rules) : Bool :=
  playerCanUseCard hand deck scratch card && validPlayOnPile pile card

def insertUniqueCard {rules} (xs : List (Card rules)) (c : Card rules) : List (Card rules) :=
  if xs.any (· == c) then xs else c :: xs

/-- Distinct spendable tops: hand, deck top, each scratch pile top. -/
def playableCards {rules} (hand deck : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) : List (Card rules) :=
  let fromHand := hand.foldl insertUniqueCard []
  let withDeck :=
    match playerDeckTop deck with
    | some top => insertUniqueCard fromHand top
    | none => fromHand
  (List.finRange rules.maxPiles).foldl (fun acc pile =>
    match pileTop (scratch.get pile) with
    | some top => insertUniqueCard acc top
    | none => acc) withDeck

/-- Table play spend order: deck top, then hand, then first matching scratch top. -/
def takePlayerCard {rules} (hand deck : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) :
    Option (List (Card rules) × List (Card rules) × Vector (List (Card rules)) rules.maxPiles) :=
  match playerDeckTop deck with
  | some top =>
    if top == card then some (hand, deck.tail, scratch)
    else
      match removeCardFromHand hand card with
      | some hand' => some (hand', deck, scratch)
      | none =>
        match popScratchTop scratch card with
        | some scratch' => some (hand, deck, scratch')
        | none => none
  | none =>
    match removeCardFromHand hand card with
    | some hand' => some (hand', deck, scratch)
    | none =>
      match popScratchTop scratch card with
      | some scratch' => some (hand, deck, scratch')
      | none => none

/-- Discard spend order: hand, then scratch top (never deck). -/
def takeDiscardCard {rules} (hand : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) :
    Option (List (Card rules) × Vector (List (Card rules)) rules.maxPiles) :=
  match removeCardFromHand hand card with
  | some hand' => some (hand', scratch)
  | none =>
    match popScratchTop scratch card with
    | some scratch' => some (hand, scratch')
    | none => none

def firstPile (rules : Rules) : PileNumber rules :=
  ⟨0, rules.maxPiles_pos⟩

def emptyPiles (rules : Rules) : Vector (List (Card rules)) rules.maxPiles :=
  Vector.ofFn fun _ => []

def pushScratchCard {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) (pile : PileNumber rules)
    (card : Card rules) : Vector (List (Card rules)) rules.maxPiles :=
  stacks.set pile (card :: stacks.get pile)

def tablePile {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) (pile : PileNumber rules) :
    List (Card rules) :=
  stacks.get pile

def pushTableCard {rules} (stacks : Vector (List (Card rules)) rules.maxPiles) (pile : PileNumber rules)
    (card : Card rules) : Vector (List (Card rules)) rules.maxPiles :=
  stacks.set pile (card :: stacks.get pile)

def afterTablePlay {rules} (stacks : Vector (List (Card rules)) rules.maxPiles)
    (globalDiscard : List (Card rules)) (pile : PileNumber rules) (card : Card rules) :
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

def shuffleCards {rules ρ} [Rng ρ] (cards : List (Card rules)) (rng : ρ) : List (Card rules) × ρ :=
  cards.foldl (fun acc c =>
    let (deck, rng) := acc
    let (slot, rng') :=
      if deck.isEmpty then (0, rng)
      else
        let (n, rng'') := Rng.nextNat rng (deck.length + 1) (by omega)
        (n, rng'')
    (listInsertAt deck slot c, rng')) ([], rng)

/-- One `Pos` and one `Neg` card for each value `1 … maxCardNumber`. -/
def uniqueCards (rules : Rules) : List (Card rules) :=
  (List.finRange rules.maxCardNumber).flatMap fun number =>
    let count := rules.cardDistribution number.val
    List.replicate count [{ sign := .Pos, number := number }, { sign := .Neg, number := number }] |>.flatten

/-- Full shuffled stock: enough repeats of `uniqueCards` to deal every player a hand and deck. Remaining
    cards stay in the draw pile after `newGame`. -/
def fullDeck (rules : Rules) : List (Card rules) :=
  let unique := uniqueCards rules
  let dealTotal := rules.numPlayers * (rules.maxHandSize + rules.maxPlayerDeckSize)
  let uniqueCount := unique.length
  let repeats :=
    if uniqueCount == 0 then 0
    else (dealTotal + uniqueCount - 1) / uniqueCount
  let reps := max repeats 1
  List.replicate reps unique |>.flatten

def dealFrom {rules} (count : Nat) (cards : List (Card rules)) : List (Card rules) × List (Card rules) :=
  if count == 0 then ([], cards)
  else
    match cards with
    | [] => ([], [])
    | c :: rest =>
      let (dealt, remaining) := dealFrom (count - 1) rest
      (c :: dealt, remaining)

def dealOpening {rules} (cards : List (Card rules)) :
    (Player rules.numPlayers → List (Card rules)) × (Player rules.numPlayers → List (Card rules)) × List (Card rules) :=
  (List.finRange rules.numPlayers).foldl
    (fun (hands, decks, pile) player =>
      let (hand', pile') := dealFrom rules.maxHandSize pile
      let (deck', pile'') := dealFrom rules.maxPlayerDeckSize pile'
      (fun p => if p == player then hand' else hands p,
        fun p => if p == player then deck' else decks p,
        pile''))
    (fun _ => [], fun _ => [], cards)

/-- Shuffle `fullDeck`, deal hands and player decks, leave the rest on `drawPile`. Table piles, discard,
    and scratch piles start empty; `currentPlayer` is player `0`. -/
def newGame {ρ} [Rng ρ] (rules : Rules) (seed : Nat) :
    Game.State ρ rules :=
  let rng := Rng.ofSeed seed
  let (shuffled, rng') := shuffleCards (fullDeck rules) rng
  let (playerHand, playerDeck, drawPile) := dealOpening shuffled
  { playedCards := emptyPiles rules
    drawPile
    playerHand
    playerDeck
    playerScratchPiles := fun _ => emptyPiles rules
    discardPile := []
    currentPlayer := ⟨0, rules.numPlayers_pos⟩
    rng := rng'
  }

/-- Refill `hand` to `rules.maxHandSize` from `drawPile`. If `drawPile` is empty, shuffle `discard`
    into a new `drawPile` (clearing `discard`) and continue; otherwise stop with cards still in `discard`. -/
partial def drawToMaxHand {rules ρ} [Rng ρ] (hand draw discard : List (Card rules)) (rng : ρ) :
    List (Card rules) × List (Card rules) × List (Card rules) × ρ :=
  if hand.length >= rules.maxHandSize then
    (hand, draw, discard, rng)
  else
    match draw with
    | c :: rest => drawToMaxHand (c :: hand) rest discard rng
    | [] =>
      match discard with
      | [] => (hand, [], [], rng)
      | _ =>
        let (shuffled, rng') := shuffleCards discard rng
        drawToMaxHand hand shuffled [] rng'

namespace State

def topUpHand {rules ρ} [Rng ρ] (st : Game.State ρ rules) (player : Player rules.numPlayers) :
    Game.State ρ rules :=
  let (hand', deck', discard', rng') :=
    drawToMaxHand (st.playerHand player) st.drawPile st.discardPile st.rng
  { st with
    playerHand := fun pl => if pl == player then hand' else st.playerHand pl
    drawPile := deck'
    discardPile := discard'
    rng := rng'
  }

def beginTurn {rules ρ} [Rng ρ] (st : Game.State ρ rules) :
    Game.State ρ rules :=
  st.topUpHand st.currentPlayer

def legalPlayCard {rules ρ} [Rng ρ] (st : Game.State ρ rules) (pile : PileNumber rules) (card : Card rules) :
    Bool :=
  let hand := st.playerHand st.currentPlayer
  let deck := st.playerDeck st.currentPlayer
  let scratch := st.playerScratchPiles st.currentPlayer
  legalPlayCardFrom hand deck scratch (tablePile st.playedCards pile) card

def legalMove {rules ρ} [Rng ρ] (st : Game.State ρ rules) (m : Move rules) : Bool :=
  let hand := st.playerHand st.currentPlayer
  let scratch := st.playerScratchPiles st.currentPlayer
  match m with
  | .discard _scratchPile card =>
    playerCanDiscardCard hand scratch card
  | .playCard pile card =>
    st.legalPlayCard pile card

def legalMoves {rules ρ} [Rng ρ] (st : Game.State ρ rules) : List (Move rules) :=
  let hand := st.playerHand st.currentPlayer
  let deck := st.playerDeck st.currentPlayer
  let scratch := st.playerScratchPiles st.currentPlayer
  let cards := playableCards hand deck scratch
  let piles := List.finRange rules.maxPiles
  let scratchPiles := List.finRange rules.maxPiles
  let candidates :=
    cards.flatMap fun card =>
      scratchPiles.map (Move.discard · card) ++ piles.map fun pile => Move.playCard pile card
  candidates.filter (st.legalMove ·)

/-- Remove `card` from hand, deck top, or scratch top (deck first when ambiguous) and push onto
    `playedCards` pile `pile`, including max-value cap discard. -/
def applyPlayCard {rules ρ} [Rng ρ] (st : Game.State ρ rules) (pile : PileNumber rules) (card : Card rules) :
    Option (Game.State ρ rules) :=
  if !st.legalPlayCard pile card then none
  else do
    let cur := st.currentPlayer
    let (hand', deck', scratch') ←
      takePlayerCard (st.playerHand cur) (st.playerDeck cur) (st.playerScratchPiles cur) card
    let (played', discard') := afterTablePlay st.playedCards st.discardPile pile card
    let afterPlay : Game.State ρ rules := {
      playedCards := played'
      drawPile := st.drawPile
      playerHand := fun pl => if pl == cur then hand' else st.playerHand pl
      playerDeck := fun pl => if pl == cur then deck' else st.playerDeck pl
      playerScratchPiles := fun pl => if pl == cur then scratch' else st.playerScratchPiles pl
      discardPile := discard'
      currentPlayer := st.currentPlayer
      rng := st.rng
    }
    some (if hand'.isEmpty then State.beginTurn afterPlay else afterPlay)

def applyMove {rules ρ} [Rng ρ] (st : Game.State ρ rules) (m : Move rules) : Option (Game.State ρ rules) :=
  if !st.legalMove m then none
  else
    match m with
    | .discard scratchPile card => do
      let cur := st.currentPlayer
      let (hand', scratchSpent) ←
        takeDiscardCard (st.playerHand cur) (st.playerScratchPiles cur) card
      let scratch' := pushScratchCard scratchSpent scratchPile card
      let next := nextPlayer st.currentPlayer rules.numPlayers_pos
      let afterDiscard : Game.State ρ rules := {
        playedCards := st.playedCards
        drawPile := st.drawPile
        playerHand := fun pl => if pl == cur then hand' else st.playerHand pl
        playerDeck := st.playerDeck
        playerScratchPiles := fun pl =>
          if pl == cur then scratch' else st.playerScratchPiles pl
        discardPile := st.discardPile
        currentPlayer := next
        rng := st.rng
      }
      some (State.beginTurn afterDiscard)
    | .playCard pile card =>
      st.applyPlayCard pile card

end State

structure LegalStep {ρ} [Rng ρ] (rules : Rules) (stBefore : Game.State ρ rules) where
  move : Move rules
  stAfter : Game.State ρ rules
  hn : 0 < rules.numPlayers
  legal : stBefore.legalMove move = true
  applied : State.applyMove stBefore move = some stAfter

inductive LegalTrace {ρ} [Rng ρ] (rules : Rules) : Game.State ρ rules → Type
  | stop (st₀ : Game.State ρ rules) : LegalTrace rules st₀
  | step {st} (s : LegalStep rules st) (rest : LegalTrace rules s.stAfter) :
      LegalTrace rules st

def LegalTrace.moves {rules ρ} [Rng ρ] {st : Game.State ρ rules} :
    LegalTrace rules st → List (Move rules)
  | .stop _ => []
  | .step s rest => s.move :: moves rest

def LegalTrace.finalState {rules ρ} [Rng ρ] {st : Game.State ρ rules} :
    LegalTrace rules st → Game.State ρ rules
  | .stop st' => st'
  | .step _ rest => finalState rest

partial def State.runTurn {rules ρ} [Rng ρ] (st : Game.State ρ rules) (moves : List (Move rules)) :
    Option (Game.State ρ rules) :=
  match moves with
  | [] => some st
  | m :: rest =>
    if !st.legalMove m then none
    else match st.applyMove m with
      | none => none
      | some st' => st'.runTurn rest

def State.isLegalTurn {rules ρ} [Rng ρ] (st : Game.State ρ rules) (turn : Turn rules) : Bool :=
  (st.runTurn turn).isSome

end Game
