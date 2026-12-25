import FlipBo.Card
import FlipBo.Game
import FlipBo.Proto.Format
import FlipBo.Rng
import FlipBo.Rules

namespace Wire.Codec

open Wire.Format
open Game Rules Rng
open Lcg

/-! Protobuf encode/decode for `flip_bo.rules.v1` messages (`stdRules` / `Lcg` only). -/

abbrev WireState := Game.State Lcg stdRules
abbrev WireMove := Game.Move stdRules
abbrev WireCard := Card stdRules

def finOfFace (face : Nat) : Option (Fin stdRules.maxCardNumber) :=
  if h : face ≥ 1 ∧ face ≤ stdRules.maxCardNumber then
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

def encodeCard (c : WireCard) : ByteArray :=
  encodeUInt32Field 1 (encodeSign c.sign) ++ encodeUInt32Field 2 (UInt32.ofNat c.natNumber)

def decodeCard (bs : ByteArray) : Option WireCard := do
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
  let number ← finOfFace face
  return { sign, number }

def encodeCardsField (fieldNum : UInt64) (cards : List WireCard) : ByteArray :=
  cards.foldl (fun acc c => bytesAppend acc (encodeSubmessage fieldNum (encodeCard c))) ByteArray.empty

def decodeCardsRepeated (bs : ByteArray) (fieldNum : UInt64) : List WireCard :=
  decodeRepeated bs fieldNum decodeCard

def encodePile (pile : List WireCard) : ByteArray :=
  encodeCardsField 1 pile

def decodePile (bs : ByteArray) : Option (List WireCard) :=
  let cards := decodeCardsRepeated bs 1
  some cards

def encodePilesField (fieldNum : UInt64) (piles : List (List WireCard)) : ByteArray :=
  piles.foldl (fun acc p => bytesAppend acc (encodeSubmessage fieldNum (encodePile p))) ByteArray.empty

def decodePilesRepeated (bs : ByteArray) (fieldNum : UInt64) : List (List WireCard) :=
  decodeRepeated bs fieldNum fun payload => some (decodeCardsRepeated payload 1)

structure WirePlayerState where
  hand : List WireCard
  scratchPiles : List (List WireCard)
  playerDeck : List WireCard

def encodePlayerState (ps : WirePlayerState) : ByteArray :=
  encodeCardsField 1 ps.hand ++
    encodePilesField 2 ps.scratchPiles ++
    encodeCardsField 3 ps.playerDeck

def decodePlayerState (bs : ByteArray) : Option WirePlayerState :=
  some {
    hand := decodeCardsRepeated bs 1
    scratchPiles := decodePilesRepeated bs 2
    playerDeck := decodeCardsRepeated bs 3
  }

structure WireGameState where
  playedPiles : List (List WireCard)
  drawPile : List WireCard
  discardPile : List WireCard
  players : List WirePlayerState
  currentPlayer : Nat
  rngState : UInt64

def encodeGameState (w : WireGameState) : ByteArray :=
  encodePilesField 1 w.playedPiles ++
    encodeCardsField 2 w.drawPile ++
    encodeCardsField 3 w.discardPile ++
    w.players.foldl (fun acc ps => bytesAppend acc (encodeSubmessage 4 (encodePlayerState ps))) ByteArray.empty ++
    encodeUInt32Field 5 (UInt32.ofNat w.currentPlayer) ++
    encodeUInt64Field 6 w.rngState

def emptyWireGameState : WireGameState :=
  { playedPiles := [], drawPile := [], discardPile := [], players := [], currentPlayer := 0,
    rngState := 0 }

def decodeGameState (bs : ByteArray) : Option WireGameState := do
  foldFields bs 0 bs.size emptyWireGameState fun acc fieldNum wireType payload =>
    if fieldNum == 1 && wireType == 2 then
      let pile := decodeCardsRepeated payload 1
      some { acc with playedPiles := acc.playedPiles ++ [pile] }
    else if fieldNum == 2 && wireType == 2 then
      do
        let c ← decodeCard payload
        pure { acc with drawPile := acc.drawPile ++ [c] }
    else if fieldNum == 3 && wireType == 2 then
      do
        let c ← decodeCard payload
        pure { acc with discardPile := acc.discardPile ++ [c] }
    else if fieldNum == 4 && wireType == 2 then
      do
        let ps ← decodePlayerState payload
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

def listToVector {n} {α} (xs : List α) : Option (Vector α n) :=
  if h : xs.length = n then
    some (Vector.ofFn fun i : Fin n =>
      xs.get ⟨i, by simp [h]⟩)
  else
    none

def wirePlayerToState (ps : WirePlayerState) : Option (List WireCard × Vector (List WireCard) stdRules.maxPiles × List WireCard) := do
  let scratch ← listToVector ps.scratchPiles
  pure (ps.hand, scratch, ps.playerDeck)

def stateToWire (st : WireState) : WireGameState :=
  let playedPiles := st.playedCards.toList
  let players :=
    (List.finRange stdRules.numPlayers).map fun p =>
      { hand := st.playerHand p
        scratchPiles := (st.playerScratchPiles p).toList
        playerDeck := st.playerDeck p }
  { playedPiles := playedPiles
    drawPile := st.drawPile
    discardPile := st.discardPile
    players := players
    currentPlayer := st.currentPlayer.val
    rngState := st.rng.state }

def wireToState (w : WireGameState) : Option WireState :=
  if hlen : w.players.length = stdRules.numPlayers then
    if hcur : w.currentPlayer < stdRules.numPlayers then do
      let playedCards ← listToVector w.playedPiles
      let rng : Lcg := { seed := w.rngState.toNat, state := w.rngState }
      let currentPlayer : Fin stdRules.numPlayers := ⟨w.currentPlayer, hcur⟩
      let playerIdx (p : Fin stdRules.numPlayers) : Fin w.players.length :=
        ⟨p.val, Nat.lt_of_lt_of_eq p.isLt hlen.symm⟩
      let playerScratchPiles ←
        (List.finRange stdRules.numPlayers).foldlM
          (init := fun _ => emptyPiles stdRules)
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

def encodeGameStateFull (st : WireState) : ByteArray :=
  encodeGameState (stateToWire st)

def decodeGameStateFull (bs : ByteArray) : Option WireState := do
  let w ← decodeGameState bs
  wireToState w

def encodeMove (m : WireMove) : ByteArray :=
  match m with
  | .discard scratchPile card =>
    let body := encodeSubmessage 1 (encodeCard card) ++ encodeUInt32Field 2 (UInt32.ofNat scratchPile.val)
    encodeSubmessage 1 body
  | .playCard pile card =>
    let body := encodeUInt32Field 1 (UInt32.ofNat pile.val) ++ encodeSubmessage 2 (encodeCard card)
    encodeSubmessage 2 body

structure DiscardAcc where
  card : Option WireCard
  scratchPile : Nat

def decodeDiscardPayload (bs : ByteArray) : Option WireMove := do
  let acc ← foldFields bs 0 bs.size ({ card := none, scratchPile := 0 } : DiscardAcc) fun acc fieldNum wireType payload =>
    if fieldNum == 1 && wireType == 2 then
      pure { acc with card := decodeCard payload }
    else if fieldNum == 2 && wireType == 0 then
      do
        let n ← varintPayloadToUInt32 payload
        pure { acc with scratchPile := n.toNat }
    else
      pure acc
  let card ← acc.card
  if h : acc.scratchPile < stdRules.maxPiles then
    pure (Move.discard ⟨acc.scratchPile, h⟩ card)
  else
    none

structure PlayCardAcc where
  pile : Nat
  card : Option WireCard

/-- `pile` defaults to `0`: proto3 omits zero-valued scalars on the wire. -/
def decodePlayCardPayload (bs : ByteArray) : Option WireMove := do
  let acc ← foldFields bs 0 bs.size ({ pile := 0, card := none } : PlayCardAcc) fun acc fieldNum wireType payload =>
    if fieldNum == 1 && wireType == 0 then
      do
        let n ← varintPayloadToUInt32 payload
        pure { acc with pile := n.toNat }
    else if fieldNum == 2 && wireType == 2 then
      do
        let c ← decodeCard payload
        pure { acc with card := some c }
    else
      pure acc
  let card ← acc.card
  if h : acc.pile < stdRules.maxPiles then
    pure (.playCard ⟨acc.pile, h⟩ card)
  else
    none

structure MoveAcc where found : Option WireMove

def decodeMove (bs : ByteArray) : Option WireMove := do
  let acc ← foldFields bs 0 bs.size ({ found := none } : MoveAcc) fun acc fieldNum wireType payload =>
    if acc.found.isSome then
      pure acc
    else if fieldNum == 1 && wireType == 2 then
      do
        let m ← decodeDiscardPayload payload
        pure ({ found := some m } : MoveAcc)
    else if fieldNum == 2 && wireType == 2 then
      do
        let p ← decodePlayCardPayload payload
        pure ({ found := some p } : MoveAcc)
    else
      pure acc
  acc.found

def encodeTurn (turn : List WireMove) : ByteArray :=
  turn.foldl (fun acc m => bytesAppend acc (encodeSubmessage 1 (encodeMove m))) ByteArray.empty

def encodeMovesField (fieldNum : UInt64) (moves : List WireMove) : ByteArray :=
  moves.foldl (fun acc m => bytesAppend acc (encodeSubmessage fieldNum (encodeMove m))) ByteArray.empty

def decodeMovesRepeated (bs : ByteArray) : List WireMove :=
  decodeRepeated bs 1 decodeMove

def decodeTurn (bs : ByteArray) : List WireMove :=
  decodeMovesRepeated bs

def encodeTurnsField (turns : List (List WireMove)) : ByteArray :=
  turns.foldl (fun acc turn => bytesAppend acc (encodeSubmessage 2 (encodeTurn turn))) ByteArray.empty

def decodeTurnsRepeated (bs : ByteArray) : List (List WireMove) :=
  decodeRepeated bs 2 fun payload => some (decodeTurn payload)

end Wire.Codec
