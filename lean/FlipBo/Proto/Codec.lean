import FlipBo.Card
import FlipBo.Game
import FlipBo.Proto.Format
import FlipBo.Rng
import FlipBo.Rules

namespace Wire.Codec

open Wire.Format
open Game Rng
open Lcg

/-! Protobuf encode/decode for `flip_bo.rules.v1` messages (`Lcg` only). `GameState.rules` carries
    the rules every card, pile index and seat in the state is checked against. -/

abbrev WireState (rules : Rules) := Game.State Lcg rules
abbrev WireMove (rules : Rules) := Game.Move rules
abbrev WireCard (rules : Rules) := Card rules

/-- `Rules` message fields in wire order: max card number, max piles, max hand size, players, deck size. -/
abbrev RulesTuple := UInt32 × UInt32 × UInt32 × UInt32 × UInt32

def rulesToTuple (rules : Rules) : RulesTuple :=
  (UInt32.ofNat rules.maxCardNumber,
    UInt32.ofNat rules.maxPiles,
    UInt32.ofNat rules.maxHandSize,
    UInt32.ofNat rules.numPlayers,
    UInt32.ofNat rules.maxPlayerDeckSize)

def rulesOfTuple? : RulesTuple → Option Rules
  | (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) =>
    Rules.ofSizes? maxCardNumber.toNat maxPiles.toNat maxHandSize.toNat numPlayers.toNat
      maxPlayerDeckSize.toNat

def encodeRules : RulesTuple → ByteArray
  | (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) =>
    encodeUInt32Field 1 maxCardNumber ++
      encodeUInt32Field 2 maxPiles ++
      encodeUInt32Field 3 maxHandSize ++
      encodeUInt32Field 4 numPlayers ++
      encodeUInt32Field 5 maxPlayerDeckSize

/-- `none` for an all-zero (empty) message. -/
def decodeRulesMessage (bs : ByteArray) : Option RulesTuple := do
  let (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) ←
    foldFields bs 0 bs.size (0, 0, 0, 0, 0) fun
      (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) fieldNum _ payload =>
      if fieldNum == 1 then do
        let n ← varintPayloadToUInt32 payload
        pure (n, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize)
      else if fieldNum == 2 then do
        let n ← varintPayloadToUInt32 payload
        pure (maxCardNumber, n, maxHandSize, numPlayers, maxPlayerDeckSize)
      else if fieldNum == 3 then do
        let n ← varintPayloadToUInt32 payload
        pure (maxCardNumber, maxPiles, n, numPlayers, maxPlayerDeckSize)
      else if fieldNum == 4 then do
        let n ← varintPayloadToUInt32 payload
        pure (maxCardNumber, maxPiles, maxHandSize, n, maxPlayerDeckSize)
      else if fieldNum == 5 then do
        let n ← varintPayloadToUInt32 payload
        pure (maxCardNumber, maxPiles, maxHandSize, numPlayers, n)
      else
        pure (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize)
  if maxCardNumber == 0 && maxPiles == 0 && maxHandSize == 0 && numPlayers == 0 && maxPlayerDeckSize == 0 then
    none
  else
    pure (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize)

def finOfFace (rules : Rules) (face : Nat) : Option (Fin rules.maxCardNumber) :=
  if h : face ≥ 1 ∧ face ≤ rules.maxCardNumber then
    some ⟨face - 1, by omega⟩
  else
    none

def decodeSign (n : UInt32) : Option Card.Sign :=
  match n.toNat with
  | 1 => some .Pos
  | 2 => some .Neg
  | _ => none

def encodeSign (s : Card.Sign) : UInt32 :=
  match s with
  | .Pos => 1
  | .Neg => 2

def encodeCard {rules} (c : WireCard rules) : ByteArray :=
  encodeUInt32Field 1 (encodeSign c.sign) ++ encodeUInt32Field 2 (UInt32.ofNat c.natNumber)

def decodeCard (rules : Rules) (bs : ByteArray) : Option (WireCard rules) := do
  let (sign?, face?) ← foldFields bs 0 bs.size (none, none) fun (sign?, face?) fieldNum _ payload =>
    if fieldNum == 1 then
      do
        let n ← varintPayloadToUInt32 payload
        let s ← decodeSign n
        pure (some s, face?)
    else if fieldNum == 2 then
      do
        let n ← varintPayloadToUInt32 payload
        pure (sign?, some n.toNat)
    else
      pure (sign?, face?)
  let sign ← sign?
  let face ← face?
  let number ← finOfFace rules face
  return { sign, number }

def encodeCardsField {rules} (fieldNum : UInt64) (cards : List (WireCard rules)) : ByteArray :=
  cards.foldl (fun acc c => bytesAppend acc (encodeSubmessage fieldNum (encodeCard c))) ByteArray.empty

def decodeCardsRepeated (rules : Rules) (bs : ByteArray) (fieldNum : UInt64) : List (WireCard rules) :=
  decodeRepeated bs fieldNum (decodeCard rules)

def encodePile {rules} (pile : List (WireCard rules)) : ByteArray :=
  encodeCardsField 1 pile

def encodePilesField {rules} (fieldNum : UInt64) (piles : List (List (WireCard rules))) : ByteArray :=
  piles.foldl (fun acc p => bytesAppend acc (encodeSubmessage fieldNum (encodePile p))) ByteArray.empty

def decodePilesRepeated (rules : Rules) (bs : ByteArray) (fieldNum : UInt64) : List (List (WireCard rules)) :=
  decodeRepeated bs fieldNum fun payload => some (decodeCardsRepeated rules payload 1)

structure WirePlayerState (rules : Rules) where
  hand : List (WireCard rules)
  scratchPiles : List (List (WireCard rules))
  playerDeck : List (WireCard rules)

def encodePlayerState {rules} (ps : WirePlayerState rules) : ByteArray :=
  encodeCardsField 1 ps.hand ++
    encodePilesField 2 ps.scratchPiles ++
    encodeCardsField 3 ps.playerDeck

def decodePlayerState (rules : Rules) (bs : ByteArray) : Option (WirePlayerState rules) :=
  some {
    hand := decodeCardsRepeated rules bs 1
    scratchPiles := decodePilesRepeated rules bs 2
    playerDeck := decodeCardsRepeated rules bs 3
  }

structure WireGameState (rules : Rules) where
  playedPiles : List (List (WireCard rules))
  drawPile : List (WireCard rules)
  discardPile : List (WireCard rules)
  players : List (WirePlayerState rules)
  currentPlayer : Nat
  rngState : UInt64

def encodeGameState {rules} (w : WireGameState rules) : ByteArray :=
  encodePilesField 1 w.playedPiles ++
    encodeCardsField 2 w.drawPile ++
    encodeCardsField 3 w.discardPile ++
    w.players.foldl (fun acc ps => bytesAppend acc (encodeSubmessage 4 (encodePlayerState ps))) ByteArray.empty ++
    encodeUInt32Field 5 (UInt32.ofNat w.currentPlayer) ++
    encodeUInt64Field 6 w.rngState ++
    encodeSubmessage 7 (encodeRules (rulesToTuple rules))

def emptyWireGameState (rules : Rules) : WireGameState rules :=
  { playedPiles := [], drawPile := [], discardPile := [], players := [], currentPlayer := 0,
    rngState := 0 }

/-- Decode with known `rules`; field 7 (`rules`) is read separately by `decodeStateRules`. -/
def decodeGameState (rules : Rules) (bs : ByteArray) : Option (WireGameState rules) := do
  foldFields bs 0 bs.size (emptyWireGameState rules) fun acc fieldNum wireType payload =>
    if fieldNum == 1 && wireType == 2 then
      let pile := decodeCardsRepeated rules payload 1
      some { acc with playedPiles := acc.playedPiles ++ [pile] }
    else if fieldNum == 2 && wireType == 2 then
      do
        let c ← decodeCard rules payload
        pure { acc with drawPile := acc.drawPile ++ [c] }
    else if fieldNum == 3 && wireType == 2 then
      do
        let c ← decodeCard rules payload
        pure { acc with discardPile := acc.discardPile ++ [c] }
    else if fieldNum == 4 && wireType == 2 then
      do
        let ps ← decodePlayerState rules payload
        pure { acc with players := acc.players ++ [ps] }
    else if fieldNum == 5 then
      do
        let n ← varintPayloadToUInt32 payload
        pure { acc with currentPlayer := n.toNat }
    else if fieldNum == 6 then
      do
        let n ← varintPayloadToUInt64 payload
        pure { acc with rngState := n }
    else
      pure acc

/-- `GameState.rules`, or `stdRules` when the field is absent; `none` when present but invalid. -/
def decodeStateRules (bs : ByteArray) : Option Rules := do
  let tuple? ← foldFields bs 0 bs.size (none : Option RulesTuple) fun acc fieldNum wireType payload =>
    if fieldNum == 7 && wireType == 2 then
      pure (decodeRulesMessage payload)
    else
      pure acc
  match tuple? with
  | none => pure stdRules
  | some tuple => rulesOfTuple? tuple

def listToVector {n} {α} (xs : List α) : Option (Vector α n) :=
  if h : xs.length = n then
    some (Vector.ofFn fun i : Fin n =>
      xs.get ⟨i, by simp [h]⟩)
  else
    none

def stateToWire {rules} (st : WireState rules) : WireGameState rules :=
  let playedPiles := st.playedCards.toList
  let players :=
    (List.finRange rules.numPlayers).map fun p =>
      { hand := st.playerHand p
        scratchPiles := (st.playerScratchPiles p).toList
        playerDeck := st.playerDeck p }
  { playedPiles := playedPiles
    drawPile := st.drawPile
    discardPile := st.discardPile
    players := players
    currentPlayer := st.currentPlayer.val
    rngState := st.rng.state }

def wireToState (rules : Rules) (w : WireGameState rules) : Option (WireState rules) :=
  if hlen : w.players.length = rules.numPlayers then
    if hcur : w.currentPlayer < rules.numPlayers then do
      let playedCards ← listToVector w.playedPiles
      let rng : Lcg := { seed := w.rngState.toNat, state := w.rngState }
      let currentPlayer : Fin rules.numPlayers := ⟨w.currentPlayer, hcur⟩
      let playerIdx (p : Fin rules.numPlayers) : Fin w.players.length :=
        ⟨p.val, Nat.lt_of_lt_of_eq p.isLt hlen.symm⟩
      let playerScratchPiles ←
        (List.finRange rules.numPlayers).foldlM
          (init := fun _ => emptyPiles rules)
          fun seatScratch p => do
            let v ← listToVector (w.players.get (playerIdx p)).scratchPiles
            return fun q => if q == p then v else seatScratch q
      pure {
        playedCards := playedCards
        drawPile := w.drawPile
        playerHand := fun p => (w.players.get (playerIdx p)).hand
        playerDeck := fun p => (w.players.get (playerIdx p)).playerDeck
        playerScratchPiles
        discardPile := w.discardPile
        currentPlayer := currentPlayer
        rng := rng
      }
    else
      none
  else
    none

def encodeGameStateFull {rules} (st : WireState rules) : ByteArray :=
  encodeGameState (stateToWire st)

def decodeGameStateFull (bs : ByteArray) : Option ((rules : Rules) × WireState rules) := do
  let rules ← decodeStateRules bs
  let w ← decodeGameState rules bs
  let st ← wireToState rules w
  pure ⟨rules, st⟩

def encodeMove {rules} (m : WireMove rules) : ByteArray :=
  match m with
  | .discard scratchPile card =>
    let body := encodeSubmessage 1 (encodeCard card) ++ encodeUInt32Field 2 (UInt32.ofNat scratchPile.val)
    encodeSubmessage 1 body
  | .playCard pile card =>
    let body := encodeUInt32Field 1 (UInt32.ofNat pile.val) ++ encodeSubmessage 2 (encodeCard card)
    encodeSubmessage 2 body

structure DiscardAcc (rules : Rules) where
  card : Option (WireCard rules)
  scratchPile : Nat

def decodeDiscardPayload (rules : Rules) (bs : ByteArray) : Option (WireMove rules) := do
  let acc ← foldFields bs 0 bs.size ({ card := none, scratchPile := 0 } : DiscardAcc rules)
    fun acc fieldNum wireType payload =>
      if fieldNum == 1 && wireType == 2 then
        pure { acc with card := decodeCard rules payload }
      else if fieldNum == 2 && wireType == 0 then
        do
          let n ← varintPayloadToUInt32 payload
          pure { acc with scratchPile := n.toNat }
      else
        pure acc
  let card ← acc.card
  if h : acc.scratchPile < rules.maxPiles then
    pure (Move.discard ⟨acc.scratchPile, h⟩ card)
  else
    none

structure PlayCardAcc (rules : Rules) where
  pile : Nat
  card : Option (WireCard rules)

/-- `pile` defaults to `0`: proto3 omits zero-valued scalars on the wire. -/
def decodePlayCardPayload (rules : Rules) (bs : ByteArray) : Option (WireMove rules) := do
  let acc ← foldFields bs 0 bs.size ({ pile := 0, card := none } : PlayCardAcc rules)
    fun acc fieldNum wireType payload =>
      if fieldNum == 1 && wireType == 0 then
        do
          let n ← varintPayloadToUInt32 payload
          pure { acc with pile := n.toNat }
      else if fieldNum == 2 && wireType == 2 then
        do
          let c ← decodeCard rules payload
          pure { acc with card := some c }
      else
        pure acc
  let card ← acc.card
  if h : acc.pile < rules.maxPiles then
    pure (.playCard ⟨acc.pile, h⟩ card)
  else
    none

structure MoveAcc (rules : Rules) where found : Option (WireMove rules)

def decodeMove (rules : Rules) (bs : ByteArray) : Option (WireMove rules) := do
  let acc ← foldFields bs 0 bs.size ({ found := none } : MoveAcc rules) fun acc fieldNum wireType payload =>
    if acc.found.isSome then
      pure acc
    else if fieldNum == 1 && wireType == 2 then
      do
        let m ← decodeDiscardPayload rules payload
        pure ({ found := some m } : MoveAcc rules)
    else if fieldNum == 2 && wireType == 2 then
      do
        let p ← decodePlayCardPayload rules payload
        pure ({ found := some p } : MoveAcc rules)
    else
      pure acc
  acc.found

def encodeTurn {rules} (turn : List (WireMove rules)) : ByteArray :=
  turn.foldl (fun acc m => bytesAppend acc (encodeSubmessage 1 (encodeMove m))) ByteArray.empty

def encodeMovesField {rules} (fieldNum : UInt64) (moves : List (WireMove rules)) : ByteArray :=
  moves.foldl (fun acc m => bytesAppend acc (encodeSubmessage fieldNum (encodeMove m))) ByteArray.empty

def decodeMovesRepeated (rules : Rules) (bs : ByteArray) : List (WireMove rules) :=
  decodeRepeated bs 1 (decodeMove rules)

def decodeTurn (rules : Rules) (bs : ByteArray) : List (WireMove rules) :=
  decodeMovesRepeated rules bs

def encodeTurnsField {rules} (turns : List (List (WireMove rules))) : ByteArray :=
  turns.foldl (fun acc turn => bytesAppend acc (encodeSubmessage 2 (encodeTurn turn))) ByteArray.empty

def decodeTurnsRepeated (rules : Rules) (bs : ByteArray) : List (List (WireMove rules)) :=
  decodeRepeated bs 2 fun payload => some (decodeTurn rules payload)

end Wire.Codec
