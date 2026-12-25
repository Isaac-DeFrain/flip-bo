import FlipBo.Card
import FlipBo.Game
import FlipBo.Proto.Wire
import FlipBo.Rules

open FlipBo.Proto
open Wire.Codec
open Wire.Format
open Game
open Rules
open Card

namespace ProtoWireTests

abbrev WireState := FlipBo.Proto.WireState stdRules
abbrev WireMove := FlipBo.Proto.WireMove stdRules
abbrev WireCard := Card stdRules

def sampleState : WireState :=
  Game.newGame stdRules 42

def card₁ : WireCard :=
  { sign := .Pos, number := ⟨0, by decide⟩ }

def sampleDiscard : WireMove :=
  .discard ⟨0, stdRules.maxPiles_pos⟩ card₁

def samplePlayCard : WireMove :=
  .playCard ⟨0, stdRules.maxPiles_pos⟩ card₁

def sampleTurn : List WireMove :=
  [sampleDiscard]

#guard decodeCard stdRules (encodeCard card₁) == some card₁
#guard decodeMove stdRules (encodeMove sampleDiscard) == some sampleDiscard
#guard decodeMove stdRules (encodeMove samplePlayCard) == some samplePlayCard
#guard decodeTurn stdRules (encodeTurn sampleTurn) == sampleTurn

def sampleApplyMoveRequestBytes : ByteArray :=
  encodeSubmessage 5 <|
    encodeSubmessage 1 (encodeGameStateFull sampleState) ++
      encodeSubmessage 2 (encodeMove sampleDiscard)

#guard match decodeRequest sampleApplyMoveRequestBytes with
  | .applyMove st m =>
    encodeGameStateFull st == encodeGameStateFull sampleState &&
      encodeMove m == encodeMove sampleDiscard
  | _ => false

/-- Small custom game: max card 3, 2 piles, hand 2, 2 players, deck 4. -/
def customTuple : RulesTuple := (3, 2, 2, 2, 4)

#guard (rulesOfTuple? customTuple).isSome
#guard (rulesOfTuple? (3, 0, 2, 2, 4)).isNone

def newGameRequestBytes (rules : RulesTuple) : ByteArray :=
  encodeSubmessage 3 <|
    encodeUInt64Field 1 7 ++ encodeSubmessage 2 (encodeRules rules)

/-- Rules echoed back in `GameStateReply.state.rules`, decoded from a full `NewGame` response. -/
def newGameReplyRules? (rules : RulesTuple) : Option RulesTuple :=
  match handleRequest (decodeRequest (newGameRequestBytes rules)) with
  | .gameState st =>
    decodeStateRules (encodeGameStateFull st) |>.map rulesToTuple
  | _ => none

#guard newGameReplyRules? customTuple == some customTuple

#guard match handleRequest (decodeRequest (newGameRequestBytes (3, 0, 2, 2, 4))) with
  | .error code _ => code == "invalid_rules"
  | _ => false

-- Custom-rules state survives encode → decode with its rules intact.
#guard match rulesOfTuple? customTuple with
  | none => false
  | some rules =>
    let st : FlipBo.Proto.WireState rules := Game.newGame rules 5
    match decodeGameStateFull (encodeGameStateFull st) with
    | some ⟨rules', st'⟩ =>
      rulesToTuple rules' == customTuple &&
        encodeGameStateFull st' == encodeGameStateFull st &&
        (st.playerDeck ⟨0, rules.numPlayers_pos⟩).length == 4
    | none => false

def runIO : IO Unit := do
  match wireToState stdRules (stateToWire sampleState) with
  | none => throw (IO.userError "wireToState ∘ stateToWire failed")
  | some st =>
    unless encodeGameStateFull st == encodeGameStateFull sampleState do
      throw (IO.userError "stateToWire round-trip bytes differ")
  unless (decodeGameState stdRules (encodeGameState (emptyWireGameState stdRules))).isSome do
    throw (IO.userError "decode empty game state failed")
  let wire := stateToWire sampleState
  unless (decodeGameState stdRules (encodeGameState wire)).isSome do
    throw (IO.userError "decodeGameState on encodeGameState wire failed")
  let enc := encodeGameStateFull sampleState
  unless (decodeCard stdRules (encodeCard card₁) == some card₁) do
    throw (IO.userError "card round-trip failed")
  unless (decodeMove stdRules (encodeMove sampleDiscard) == some sampleDiscard) do
    throw (IO.userError "discard round-trip failed")
  unless (decodeMove stdRules (encodeMove samplePlayCard) == some samplePlayCard) do
    throw (IO.userError "playCard round-trip failed")
  unless decodeTurn stdRules (encodeTurn sampleTurn) == sampleTurn do
    throw (IO.userError "turn round-trip failed")
  match decodeGameState stdRules enc with
  | none => throw (IO.userError "decodeGameState failed")
  | some w =>
    unless w.players.length == stdRules.numPlayers do
      throw (IO.userError s!"players {w.players.length}")
    unless w.playedPiles.length == stdRules.maxPiles do
      throw (IO.userError s!"piles {w.playedPiles.length}")
  match decodeGameStateFull enc with
  | none => throw (IO.userError "decodeGameStateFull failed")
  | some ⟨_, st⟩ =>
    unless encodeGameStateFull st == enc do
      throw (IO.userError "game state bytes round-trip failed")
  IO.println "ok - proto wire round-trips"

end ProtoWireTests
