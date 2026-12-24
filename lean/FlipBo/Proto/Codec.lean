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

partial def decodeCardsRepeated (bs : ByteArray) (fieldNum : UInt64) : List WireCard :=
  let rec loop (i : Nat) (acc : List WireCard) : List WireCard :=
    if i ≥ bs.size then
      acc
    else
      match decodeVarint bs i with
      | none => acc
      | some (key, j) =>
        let f := key >>> 3
        let wireType := key &&& 7
        if f == fieldNum && wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            match decodeCard payload with
            | some c => loop endIdx (acc ++ [c])
            | none => acc
          | none => acc
        else
          match skipField bs j wireType with
          | some endIdx => loop endIdx acc
          | none => acc
  loop 0 []

def encodePile (pile : List WireCard) : ByteArray :=
  encodeCardsField 1 pile

def decodePile (bs : ByteArray) : Option (List WireCard) :=
  let cards := decodeCardsRepeated bs 1
  some cards

def encodePilesField (fieldNum : UInt64) (piles : List (List WireCard)) : ByteArray :=
  piles.foldl (fun acc p => bytesAppend acc (encodeSubmessage fieldNum (encodePile p))) ByteArray.empty

partial def decodePilesRepeated (bs : ByteArray) (fieldNum : UInt64) : List (List WireCard) :=
  let rec loop (i : Nat) (acc : List (List WireCard)) : List (List WireCard) :=
    if i ≥ bs.size then
      acc
    else
      match decodeVarint bs i with
      | none => acc
      | some (key, j) =>
        let f := key >>> 3
        let wireType := key &&& 7
        if f == fieldNum && wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            let pile := decodeCardsRepeated payload 1
            loop endIdx (acc ++ [pile])
          | none => acc
        else
          match skipField bs j wireType with
          | some endIdx => loop endIdx acc
          | none => acc
  loop 0 []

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
      let scratch0 ← listToVector (w.players.get (playerIdx ⟨0, by unfold stdRules; decide⟩)).scratchPiles
      let scratch1 ← listToVector (w.players.get (playerIdx ⟨1, by unfold stdRules; decide⟩)).scratchPiles
      pure {
        playedCards := playedCards
        drawPile := w.drawPile
        playerHand := fun p => (w.players.get (playerIdx p)).hand
        playerDeck := fun p => (w.players.get (playerIdx p)).playerDeck
        playerScratchPiles := fun
          | ⟨0, _⟩ => scratch0
          | ⟨1, _⟩ => scratch1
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

def decodePlayCardPayload (bs : ByteArray) : Option WireMove := do
  let (pile?, card?) ← foldFields bs 0 bs.size (none, none) fun (pile?, card?) fieldNum wireType payload =>
    if fieldNum == 1 then
      do
        let n ← varintPayloadToUInt32 payload
        pure (some n.toNat, card?)
    else if fieldNum == 2 && wireType == 2 then
      do
        let c ← decodeCard payload
        pure (pile?, some c)
    else
      pure (pile?, card?)
  let pile ← pile?
  let card ← card?
  if h : pile < stdRules.maxPiles then
    pure (.playCard ⟨pile, h⟩ card)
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

partial def decodeMovesRepeated (bs : ByteArray) : List WireMove :=
  let rec loop (i : Nat) (acc : List WireMove) : List WireMove :=
    if i ≥ bs.size then
      acc
    else
      match decodeVarint bs i with
      | none => acc
      | some (key, j) =>
        let f := key >>> 3
        let wireType := key &&& 7
        if f == 1 && wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            match decodeMove payload with
            | some m => loop endIdx (acc ++ [m])
            | none => acc
          | none => acc
        else
          match skipField bs j wireType with
          | some endIdx => loop endIdx acc
          | none => acc
  loop 0 []

def decodeTurn (bs : ByteArray) : List WireMove :=
  decodeMovesRepeated bs

def encodeTurnsField (turns : List (List WireMove)) : ByteArray :=
  turns.foldl (fun acc turn => bytesAppend acc (encodeSubmessage 2 (encodeTurn turn))) ByteArray.empty

partial def decodeTurnsRepeated (bs : ByteArray) : List (List WireMove) :=
  let rec loop (i : Nat) (acc : List (List WireMove)) : List (List WireMove) :=
    if i ≥ bs.size then
      acc
    else
      match decodeVarint bs i with
      | none => acc
      | some (key, j) =>
        let f := key >>> 3
        let wireType := key &&& 7
        if f == 2 && wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            loop endIdx (acc ++ [decodeTurn payload])
          | none => acc
        else
          match skipField bs j wireType with
          | some endIdx => loop endIdx acc
          | none => acc
  loop 0 []

end Wire.Codec
