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
abbrev WireMove := Wire.Codec.WireMove
abbrev WireTurn := List WireMove
abbrev WireCard := Wire.Codec.WireCard

def encodeRules (maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize : UInt32) : ByteArray :=
  encodeUInt32Field 1 maxCardNumber ++
    encodeUInt32Field 2 maxPiles ++
    encodeUInt32Field 3 maxHandSize ++
    encodeUInt32Field 4 numPlayers ++
    encodeUInt32Field 5 maxPlayerDeckSize

abbrev RulesTuple := UInt32 × UInt32 × UInt32 × UInt32 × UInt32

inductive Request where
  | ping
  | gameRules
  | newGame (seed : Nat) (rules : Option RulesTuple)
  | applyTurn (state : WireState) (turn : WireTurn)
  | applyMove (state : WireState) (move : WireMove)
  | unknown

inductive Response where
  | ping (message : String)
  | gameRules (rules : UInt32 × UInt32 × UInt32 × UInt32 × UInt32)
  | gameState (state : WireState)
  | error (code message : String)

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

def decodeNewGameRequest (bs : ByteArray) : Option (Nat × Option RulesTuple) := do
  let (seed, rules?) ←
    foldFields bs 0 bs.size ((0 : Nat), (none : Option RulesTuple)) fun (seed, rules?) fieldNum wireType payload =>
      if fieldNum == 1 then do
        let n ← varintPayloadToUInt64 payload
        pure (n.toNat, rules?)
      else if fieldNum == 2 && wireType == 2 then
        pure (seed, decodeRulesMessage payload)
      else
        pure (seed, rules?)
  pure (seed, rules?)

def decodeApplyMoveRequest (bs : ByteArray) : Option (WireState × WireMove) := do
  let (state?, move?) : Option WireState × Option WireMove ←
    foldFields bs 0 bs.size (none, none) fun (state?, move?) fieldNum wireType payload =>
      if fieldNum == 1 && wireType == 2 then
        pure (decodeGameStateFull payload, move?)
      else if fieldNum == 2 && wireType == 2 then
        pure (state?, decodeMove payload)
      else
        pure (state?, move?)
  let st ← state?
  let move ← move?
  pure (st, move)

def decodeApplyTurnRequest (bs : ByteArray) : Option (WireState × WireTurn) := do
  let (state?, turn?) : Option WireState × Option WireTurn ←
    foldFields bs 0 bs.size (none, none) fun (state?, turn?) fieldNum wireType payload =>
      if fieldNum == 1 && wireType == 2 then
        pure (decodeGameStateFull payload, turn?)
      else if fieldNum == 2 && wireType == 2 then
        pure (state?, some (decodeTurn payload))
      else
        pure (state?, turn?)
  let st ← state?
  let turn ← turn?
  if turn.isEmpty then none else pure (st, turn)

partial def decodeRequestBody (found : Request) : Decoder Request := do
  let bs ← readThe ByteArray
  let i ← get
  if i ≥ bs.size then
    return found
  match decodeVarint bs i with
  | none => return found
  | some (key, j) =>
    let fieldNum := key >>> 3
    let wireType := key &&& 7
    if wireType == 2 then
      match extractSubmessage bs j with
      | none => return found
      | some (payload, endIdx) =>
        set endIdx
        let next :=
          if fieldNum == 1 then Request.ping
          else if fieldNum == 2 then Request.gameRules
          else if fieldNum == 3 then
            match decodeNewGameRequest payload with
            | some (seed, rules?) => Request.newGame seed rules?
            | none => found
          else if fieldNum == 4 then
            match decodeApplyTurnRequest payload with
            | some (st, turn) => Request.applyTurn st turn
            | none => found
          else if fieldNum == 5 then
            match decodeApplyMoveRequest payload with
            | some (st, move) => Request.applyMove st move
            | none => found
          else found
        decodeRequestBody next
    else
      match skipField bs j wireType with
      | none => return found
      | some endIdx =>
        set endIdx
        decodeRequestBody found

def decodeRequest (bs : ByteArray) : Request :=
  Decoder.runOption bs 0 (decodeRequestBody Request.unknown) |>.getD Request.unknown

structure EngineError where
  code : String
  message : String

def rulesMatchStdRules (t : RulesTuple) : Bool :=
  let maxCardNumber := t.1.toNat
  let maxPiles := t.2.1.toNat
  let maxHandSize := t.2.2.1.toNat
  let numPlayers := t.2.2.2.1.toNat
  let maxPlayerDeckSize := t.2.2.2.2.toNat
  maxCardNumber == stdRules.maxCardNumber &&
    maxPiles == stdRules.maxPiles &&
    maxHandSize == stdRules.maxHandSize &&
    numPlayers == stdRules.numPlayers &&
    maxPlayerDeckSize == stdRules.maxPlayerDeckSize

def validateNewGameRules (rules? : Option RulesTuple) : Except EngineError Unit :=
  match rules? with
  | none => .ok ()
  | some rules =>
    if rulesMatchStdRules rules then
      .ok ()
    else
      .error { code := "unsupported_rules", message := "engine build only supports std rules" }

def encodeGameStateReply (st : WireState) : ByteArray :=
  let legal := Game.State.legalMoves st
  let body :=
    encodeSubmessage 1 (encodeGameStateFull st) ++
      encodeMovesField 2 legal
  match Game.State.winner? st with
  | none => body
  | some player => body ++ encodeUInt32Field 3 (UInt32.ofNat player.val)

def encodeResponse (resp : Response) : ByteArray :=
  match resp with
  | .ping msg =>
    encodeSubmessage 1 (encodeStringField 1 msg)
  | .gameRules (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) =>
    let rulesBody := encodeRules maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize
    encodeSubmessage 2 (encodeSubmessage 1 rulesBody)
  | .gameState st =>
    encodeSubmessage 4 (encodeGameStateReply st)
  | .error code msg =>
    encodeSubmessage 3 (encodeStringField 1 code ++ encodeStringField 2 msg)

def handle (req : Request) : Except EngineError Response :=
  match req with
  | .ping => .ok (.ping "pong")
  | .gameRules =>
    .ok (.gameRules
      (UInt32.ofNat stdRules.maxCardNumber,
        UInt32.ofNat stdRules.maxPiles,
        UInt32.ofNat stdRules.maxHandSize,
        UInt32.ofNat stdRules.numPlayers,
        UInt32.ofNat stdRules.maxPlayerDeckSize))
  | .newGame seed rules? =>
    match validateNewGameRules rules? with
    | .error e => .error e
    | .ok () =>
      let st := Game.State.beginTurn (Game.newGame stdRules seed)
      .ok (.gameState st)
  | .applyTurn st turn =>
    match Game.State.runTurnE st turn with
    | .ok st' => .ok (.gameState st')
    | .error err => .error { code := "illegal_turn", message := MoveError.message err }
  | .applyMove st move =>
    match Game.State.winner? st with
    | some _ => .error { code := "game_over", message := "game already has a winner" }
    | none =>
      match Game.State.runGame st (Game.State.applyMoveM move) with
      | .ok st' => .ok (.gameState st')
      | .error err => .error { code := "illegal_move", message := MoveError.message err }
  | .unknown => .error { code := "bad_request", message := "unrecognized or empty request" }

def handleRequest (req : Request) : Response :=
  match handle req with
  | .ok resp => resp
  | .error e => .error e.code e.message

end FlipBo.Proto
