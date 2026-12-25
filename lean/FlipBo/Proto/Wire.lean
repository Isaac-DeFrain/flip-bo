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
abbrev WireTurn (rules : Rules) := List (WireMove rules)
abbrev WireCard := Wire.Codec.WireCard

inductive Request where
  | ping
  | gameRules
  | newGame (seed : Nat) (rules : Option RulesTuple)
  | applyTurn {rules : Rules} (state : WireState rules) (turn : WireTurn rules)
  | applyMove {rules : Rules} (state : WireState rules) (move : WireMove rules)
  | unknown

inductive Response where
  | ping (message : String)
  | gameRules (rules : RulesTuple)
  | gameState {rules : Rules} (state : WireState rules)
  | error (code message : String)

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

/-- Raw `(state, second field)` payloads; the state's rules are needed to decode the second field. -/
def splitStateRequest (bs : ByteArray) : Option (ByteArray × ByteArray) := do
  let (state?, rest?) : Option ByteArray × Option ByteArray ←
    foldFields bs 0 bs.size (none, none) fun (state?, rest?) fieldNum wireType payload =>
      if fieldNum == 1 && wireType == 2 then
        pure (some payload, rest?)
      else if fieldNum == 2 && wireType == 2 then
        pure (state?, some payload)
      else
        pure (state?, rest?)
  pure (← state?, ← rest?)

def decodeApplyMoveRequest (bs : ByteArray) :
    Option ((rules : Rules) × WireState rules × WireMove rules) := do
  let (statePayload, movePayload) ← splitStateRequest bs
  let ⟨rules, st⟩ ← decodeGameStateFull statePayload
  let move ← decodeMove rules movePayload
  pure ⟨rules, st, move⟩

def decodeApplyTurnRequest (bs : ByteArray) :
    Option ((rules : Rules) × WireState rules × WireTurn rules) := do
  let (statePayload, turnPayload) ← splitStateRequest bs
  let ⟨rules, st⟩ ← decodeGameStateFull statePayload
  let turn := decodeTurn rules turnPayload
  if turn.isEmpty then none else pure ⟨rules, st, turn⟩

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
            | some ⟨_, st, turn⟩ => Request.applyTurn st turn
            | none => found
          else if fieldNum == 5 then
            match decodeApplyMoveRequest payload with
            | some ⟨_, st, move⟩ => Request.applyMove st move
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

/-- Omitted rules mean `stdRules`; sent rules must pass `Rules.ofSizes?`. -/
def newGameRules (rules? : Option RulesTuple) : Except EngineError Rules :=
  match rules? with
  | none => .ok stdRules
  | some tuple =>
    match rulesOfTuple? tuple with
    | some rules => .ok rules
    | none => .error { code := "invalid_rules", message := "every rules field must be positive" }

def encodeGameStateReply {rules} (st : WireState rules) : ByteArray :=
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
  | .gameRules rules =>
    encodeSubmessage 2 (encodeSubmessage 1 (encodeRules rules))
  | .gameState st =>
    encodeSubmessage 4 (encodeGameStateReply st)
  | .error code msg =>
    encodeSubmessage 3 (encodeStringField 1 code ++ encodeStringField 2 msg)

def handle (req : Request) : Except EngineError Response :=
  match req with
  | .ping => .ok (.ping "pong")
  | .gameRules => .ok (.gameRules (rulesToTuple stdRules))
  | .newGame seed rules? =>
    match newGameRules rules? with
    | .error e => .error e
    | .ok rules =>
      let st : WireState rules := Game.State.beginTurn (Game.newGame rules seed)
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
