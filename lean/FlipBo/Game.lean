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
    (ends on discard or when no moves remain).

    **Monads:** `RngM ρ` threads the RNG; `GameM ρ rules` is `StateT` over game `State` with `Except MoveError`
    for failed moves (`applyMoveM`, `runTurnM`). Pure entry points (`applyMove`, `runTurn`, `newGame`) run the monads. -/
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

inductive MoveError (rules : Rules) where
  | illegalMove (m : Move rules)
  | cardUnavailable (card : Card rules)
  | atMove (index : Nat) (err : MoveError rules)
deriving Repr

namespace MoveError

def message {rules} : MoveError rules → String
  | .illegalMove m => s!"illegal move: {repr m}"
  | .cardUnavailable c => s!"card unavailable: {repr c}"
  | .atMove i err => s!"move {i}: {message err}"

end MoveError

abbrev GameM (ρ : Type) (rules : Rules) [Rng ρ] := StateT (State ρ rules) (Except (MoveError rules))

def pileTop {rules} (pile : List (Card rules)) : Option (Card rules) :=
  pile.head?

def playerDeckTop {rules} (deck : List (Card rules)) : Option (Card rules) :=
  pileTop deck

/-- Lower rank opens: smaller face value, then `Neg` before `Pos`, then lower seat index. -/
def deckTopFirstPlayerRank {rules} (c : Card rules) : Nat :=
  c.natNumber * 2 + (match c.sign with | .Neg => 0 | .Pos => 1)

def openingCurrentPlayer {rules} (playerDeck : Player rules.numPlayers → List (Card rules)) :
    Player rules.numPlayers :=
  let numPos := rules.numPlayers_pos
  (List.finRange rules.numPlayers).foldl (init := (⟨0, numPos⟩ : Player rules.numPlayers)) fun best p =>
    match playerDeckTop (playerDeck best), playerDeckTop (playerDeck p) with
    | none, none => best
    | none, some _ => p
    | some _, none => best
    | some topBest, some topP =>
      let rankBest := deckTopFirstPlayerRank topBest
      let rankP := deckTopFirstPlayerRank topP
      if rankP < rankBest then p
      else if rankP > rankBest then best
      else if p.val < best.val then p
      else best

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

def winner? {rules ρ} [Rng ρ] (st : Game.State ρ rules) : Option (Player rules.numPlayers) :=
  (List.finRange rules.numPlayers).find? (st.hasWon ·)

end State

/-- First card of a run: `+1` (builds up) or `-max` (builds down). -/
def opensRun {rules} (card : Card rules) : Bool :=
  match card.sign with
  | .Pos => card.natNumber == 1
  | .Neg => card.natNumber == rules.maxCardNumber

/-- Last card of a run: `+max` or `-1`. -/
def endsRun {rules} (card : Card rules) : Bool :=
  match card.sign with
  | .Pos => card.natNumber == rules.maxCardNumber
  | .Neg => card.natNumber == 1

/-- Next card in `top`'s run: `+n` → `+(n+1)`, `-n` → `-(n-1)`. -/
def continuesRun {rules} (top card : Card rules) : Bool :=
  card.sign == top.sign &&
    match top.sign with
    | .Pos => card.natNumber == top.natNumber + 1
    | .Neg => card.natNumber + 1 == top.natNumber

/-- Table pile (`playedCards` stack): empty piles accept a run opener; otherwise continue the top's run
    or change sign at the same value. -/
def validPlayOnPile {rules} (pile : List (Card rules)) (card : Card rules) : Bool :=
  match pileTop pile with
  | none => opensRun card
  | some top =>
    continuesRun top card ||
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
  let takeDeck :=
    match playerDeckTop deck with
    | some top =>
      if top == card then some (hand, deck.tail, scratch) else none
    | none => none
  let takeHand :=
    removeCardFromHand hand card |>.map fun hand' => (hand', deck, scratch)
  let takeScratch :=
    popScratchTop scratch card |>.map fun scratch' => (hand, deck, scratch')
  takeDeck <|> takeHand <|> takeScratch

/-- Discard spend order: hand, then scratch top (never deck). -/
def takeDiscardCard {rules} (hand : List (Card rules))
    (scratch : Vector (List (Card rules)) rules.maxPiles) (card : Card rules) :
    Option (List (Card rules) × Vector (List (Card rules)) rules.maxPiles) :=
  (removeCardFromHand hand card |>.map fun hand' => (hand', scratch)) <|>
    (popScratchTop scratch card |>.map fun scratch' => (hand, scratch'))

def updateSeatHand {rules ρ} [Rng ρ] (st : State ρ rules) (seat : Player rules.numPlayers)
    (hand : List (Card rules)) : State ρ rules :=
  { st with playerHand := fun pl => if pl == seat then hand else st.playerHand pl }

def updateSeatDeck {rules ρ} [Rng ρ] (st : State ρ rules) (seat : Player rules.numPlayers)
    (deck : List (Card rules)) : State ρ rules :=
  { st with playerDeck := fun pl => if pl == seat then deck else st.playerDeck pl }

def updateSeatScratch {rules ρ} [Rng ρ] (st : State ρ rules) (seat : Player rules.numPlayers)
    (scratch : Vector (List (Card rules)) rules.maxPiles) : State ρ rules :=
  { st with playerScratchPiles := fun pl => if pl == seat then scratch else st.playerScratchPiles pl }

def withRngSt {rules ρ} [Rng ρ] (act : RngM ρ α) : StateM (State ρ rules) α := do
  let st ← get
  let (a, rng') := act.run st.rng
  modify fun s => { s with rng := rng' }
  return a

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
  if endsRun card then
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

def shuffleCardsM {rules ρ} [Rng ρ] (cards : List (Card rules)) : RngM ρ (List (Card rules)) := do
  let mut deck : List (Card rules) := []
  for c in cards do
    let slot ←
      if deck.isEmpty then pure 0
      else Rng.nextNatM (deck.length + 1) (by omega)
    deck := listInsertAt deck slot c
  return deck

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

def dealFromM {rules} (count : Nat) : StateM (List (Card rules)) (List (Card rules)) :=
  modifyGet fun pile =>
    let dealt := pile.take count
    (dealt, pile.drop count)

def dealOpeningM {rules} : StateM (List (Card rules))
    ((Player rules.numPlayers → List (Card rules)) × (Player rules.numPlayers → List (Card rules))) :=
  (List.finRange rules.numPlayers).foldlM (init := (fun _ => [], fun _ => [])) fun (hands, decks) player => do
    let hand' ← dealFromM rules.maxHandSize
    let deck' ← dealFromM rules.maxPlayerDeckSize
    return (fun p => if p == player then hand' else hands p, fun p => if p == player then deck' else decks p)

/-- Shuffle `fullDeck`, deal hands and player decks, leave the rest on `drawPile`. Table piles, discard,
    and scratch piles start empty; `currentPlayer` is player `0`. -/
def newGame {ρ} [Rng ρ] (rules : Rules) (seed : Nat) : Game.State ρ rules :=
  let rng := Rng.ofSeed seed
  let (shuffled, rng') := (shuffleCardsM (fullDeck rules)).run rng
  let ((playerHand, playerDeck), drawPile) := dealOpeningM.run shuffled
  { playedCards := emptyPiles rules
    drawPile
    playerHand
    playerDeck
    playerScratchPiles := fun _ => emptyPiles rules
    discardPile := []
    currentPlayer := ⟨0, rules.numPlayers_pos⟩
    rng := rng'
  }

namespace State

partial def drawToMaxHandM {rules ρ} [Rng ρ] (player : Player rules.numPlayers) : StateM (Game.State ρ rules) Unit := do
  let st ← get
  if (st.playerHand player).length >= rules.maxHandSize then
    return ()
  match st.drawPile with
  | c :: rest =>
    modify fun s =>
      { updateSeatHand s player (c :: s.playerHand player) with drawPile := rest }
    drawToMaxHandM player
  | [] =>
    match st.discardPile with
    | [] => return ()
    | discard =>
      let shuffled ← withRngSt (shuffleCardsM discard)
      modify fun s => { s with drawPile := shuffled, discardPile := [] }
      drawToMaxHandM player

def topUpHandM {rules ρ} [Rng ρ] (player : Player rules.numPlayers) : StateM (Game.State ρ rules) Unit :=
  drawToMaxHandM player

def beginTurnM {rules ρ} [Rng ρ] : StateM (Game.State ρ rules) Unit := do
  let st ← get
  topUpHandM st.currentPlayer

def topUpHand {rules ρ} [Rng ρ] (st : Game.State ρ rules) (player : Player rules.numPlayers) :
    Game.State ρ rules :=
  (topUpHandM player).run st |>.snd

def beginTurn {rules ρ} [Rng ρ] (st : Game.State ρ rules) : Game.State ρ rules :=
  beginTurnM.run st |>.snd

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
  if st.winner?.isSome then
    []
  else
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

def applyPlayCardM {rules ρ} [Rng ρ] (pile : PileNumber rules) (card : Card rules) : GameM ρ rules Unit := do
  let st ← get
  unless st.legalPlayCard pile card do
    throw (MoveError.illegalMove (.playCard pile card))
  let cur := st.currentPlayer
  let (hand', deck', scratch') ←
    match takePlayerCard (st.playerHand cur) (st.playerDeck cur) (st.playerScratchPiles cur) card with
    | some triple => pure triple
    | none => throw (MoveError.cardUnavailable card)
  let (played', discard') := afterTablePlay st.playedCards st.discardPile pile card
  let afterPlay : State ρ rules := {
    playedCards := played'
    drawPile := st.drawPile
    playerHand := fun pl => if pl == cur then hand' else st.playerHand pl
    playerDeck := fun pl => if pl == cur then deck' else st.playerDeck pl
    playerScratchPiles := fun pl => if pl == cur then scratch' else st.playerScratchPiles pl
    discardPile := discard'
    currentPlayer := st.currentPlayer
    rng := st.rng
  }
  set afterPlay
  if hand'.isEmpty then do
    let st' ← get
    let ⟨_, st''⟩ := beginTurnM.run st'
    set st''

def applyDiscardM {rules ρ} [Rng ρ] (scratchPile : PileNumber rules) (card : Card rules) : GameM ρ rules Unit := do
  let st ← get
  unless st.legalMove (.discard scratchPile card) do
    throw (MoveError.illegalMove (.discard scratchPile card))

  let cur := st.currentPlayer
  let (hand', scratchSpent) ←
    match takeDiscardCard (st.playerHand cur) (st.playerScratchPiles cur) card with
    | some pair => pure pair
    | none => throw (MoveError.cardUnavailable card)

  let scratch' := pushScratchCard scratchSpent scratchPile card
  let next := nextPlayer st.currentPlayer rules.numPlayers_pos
  let afterDiscard : State ρ rules := {
    playedCards := st.playedCards
    drawPile := st.drawPile
    playerHand := fun pl => if pl == cur then hand' else st.playerHand pl
    playerDeck := st.playerDeck
    playerScratchPiles := fun pl => if pl == cur then scratch' else st.playerScratchPiles pl
    discardPile := st.discardPile
    currentPlayer := next
    rng := st.rng
  }
  set afterDiscard

  let st' ← get
  let ⟨_, st''⟩ := beginTurnM.run st'
  set st''

def applyMoveM {rules ρ} [Rng ρ] (m : Move rules) : GameM ρ rules Unit :=
  match m with
  | .discard scratchPile card => applyDiscardM scratchPile card
  | .playCard pile card => applyPlayCardM pile card

def runGame {rules ρ} [Rng ρ] (st : Game.State ρ rules) (act : GameM ρ rules Unit) :
    Except (MoveError rules) (Game.State ρ rules) :=
  match act.run st with
  | .ok (_, st') => .ok st'
  | .error e => .error e

def applyPlayCard {rules ρ} [Rng ρ] (st : Game.State ρ rules) (pile : PileNumber rules) (card : Card rules) :
    Option (Game.State ρ rules) :=
  (runGame st (applyPlayCardM pile card)).toOption

def applyMove {rules ρ} [Rng ρ] (st : Game.State ρ rules) (m : Move rules) : Option (Game.State ρ rules) :=
  if !st.legalMove m then none
  else (runGame st (applyMoveM m)).toOption

def runTurnM {rules ρ} [Rng ρ] (turn : Turn rules) : GameM ρ rules Unit := do
  for (m, i) in turn.zipIdx do
    try
      applyMoveM m
    catch e =>
      match e with
      | .atMove _ _ => throw e
      | err => throw (MoveError.atMove i err)

def runTurnE {rules ρ} [Rng ρ] (st : Game.State ρ rules) (turn : Turn rules) :
    Except (MoveError rules) (Game.State ρ rules) :=
  runGame st (runTurnM turn)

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

def State.runTurn {rules ρ} [Rng ρ] (st : Game.State ρ rules) (moves : List (Move rules)) :
    Option (Game.State ρ rules) :=
  State.runTurnE st moves |>.toOption

def State.isLegalTurn {rules ρ} [Rng ρ] (st : Game.State ρ rules) (turn : Turn rules) : Bool :=
  (st.runTurn turn).isSome

end Game
