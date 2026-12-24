import FlipBo.Game
import FlipBo.Proto.Codec
import FlipBo.Proto.Format
import FlipBo.Rules

namespace FlipBo.Proto

open Game Rules
open Wire.Codec
open Wire.Format

/-! Engine RPC wire encode/decode (`flip_bo.engine.v1`). -/

abbrev WireState := Wire.Codec.WireState
abbrev WirePlay := Wire.Codec.WirePlay
abbrev WireCard := Wire.Codec.WireCard

def encodeRules (maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize : UInt32) : ByteArray :=
  encodeUInt32Field 1 maxCardNumber ++
    encodeUInt32Field 2 maxPiles ++
    encodeUInt32Field 3 maxHandSize ++
    encodeUInt32Field 4 numPlayers ++
    encodeUInt32Field 5 maxPlayerDeckSize

inductive Request where
  | ping
  | gameRules
  | newGame (seed : Nat)
  | applyPlay (state : WireState) (play : WirePlay)
  | unknown

inductive Response where
  | ping (message : String)
  | gameRules (rules : UInt32 × UInt32 × UInt32 × UInt32 × UInt32)
  | gameState (state : WireState) (legalPlays : List WirePlay)
  | error (code message : String)

def decodeNewGameSeed (bs : ByteArray) : Option Nat := do
  foldFields bs 0 bs.size (0 : Nat) fun acc fieldNum _ payload =>
    if fieldNum == 1 then
      do
        let n ← varintPayloadToUInt64 payload
        pure n.toNat
    else
      pure acc

def decodeApplyPlayRequest (bs : ByteArray) : Option (WireState × WirePlay) := do
  let (state?, play?) ← foldFields bs 0 bs.size (none, none) fun (state?, play?) fieldNum wireType payload =>
    if fieldNum == 1 && wireType == 2 then
      pure (decodeGameStateFull payload, play?)
    else if fieldNum == 2 && wireType == 2 then
      pure (state?, decodePlay payload)
    else
      pure (state?, play?)
  let st ← state?
  let p ← play?
  pure (st, p)

partial def decodeRequest (bs : ByteArray) : Request :=
  let rec loop (i : Nat) (found : Request) : Request :=
    if i >= bs.size then
      found
    else
      match decodeVarint bs i with
      | none => found
      | some (key, j) =>
        let fieldNum := key >>> 3
        let wireType := key &&& 7
        if wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            let next :=
              if fieldNum == 1 then Request.ping
              else if fieldNum == 2 then Request.gameRules
              else if fieldNum == 3 then
                match decodeNewGameSeed payload with
                | some seed => Request.newGame seed
                | none => found
              else if fieldNum == 4 then
                match decodeApplyPlayRequest payload with
                | some (st, p) => Request.applyPlay st p
                | none => found
              else
                found
            loop endIdx next
          | none => found
        else
          match skipField bs j wireType with
          | some endIdx => loop endIdx found
          | none => found
  loop 0 Request.unknown

def encodeGameStateReply (st : WireState) (legalPlays : List WirePlay) : ByteArray :=
  let body :=
    encodeSubmessage 1 (encodeGameStateFull st) ++ encodePlaysField legalPlays
  body

def encodeResponse (resp : Response) : ByteArray :=
  match resp with
  | .ping msg =>
    encodeSubmessage 1 (encodeStringField 1 msg)
  | .gameRules (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) =>
    let rulesBody := encodeRules maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize
    encodeSubmessage 2 (encodeSubmessage 1 rulesBody)
  | .gameState st legalPlays =>
    encodeSubmessage 4 (encodeGameStateReply st legalPlays)
  | .error code msg =>
    encodeSubmessage 3 (encodeStringField 1 code ++ encodeStringField 2 msg)

def handleRequest (req : Request) : Response :=
  match req with
  | .ping => .ping "pong"
  | .gameRules =>
    .gameRules
      (UInt32.ofNat stdRules.maxCardNumber,
        UInt32.ofNat stdRules.maxPiles,
        UInt32.ofNat stdRules.maxHandSize,
        UInt32.ofNat stdRules.numPlayers,
        UInt32.ofNat stdRules.maxPlayerDeckSize)
  | .newGame seed =>
    let st := Game.State.beginTurn (Game.newGame stdRules seed)
    .gameState st (Game.State.legalPlays st)
  | .applyPlay st play =>
    match Game.State.play st play with
    | none => .error "illegal_play" "play is not legal in this state"
    | some st' => .gameState st' (Game.State.legalPlays st')
  | .unknown => .error "bad_request" "unrecognized or empty request"

end FlipBo.Proto
