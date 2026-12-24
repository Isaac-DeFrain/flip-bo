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

abbrev WireState := FlipBo.Proto.WireState
abbrev WirePlay := FlipBo.Proto.WirePlay
abbrev WireCard := Card stdRules

def sampleState : WireState :=
  Game.newGame stdRules 42

def card₁ : WireCard :=
  { sign := .Pos, number := ⟨0, by decide⟩ }

def sampleDiscard : WirePlay :=
  .discard card₁

def samplePlayCard : WirePlay :=
  .playCard ⟨0, stdRules.maxPiles_pos⟩ card₁

#guard decodeCard (encodeCard card₁) == some card₁
#guard decodePlay (encodePlay sampleDiscard) == some sampleDiscard
#guard decodePlay (encodePlay samplePlayCard) == some samplePlayCard

def runIO : IO Unit := do
  match wireToState (stateToWire sampleState) with
  | none => throw (IO.userError "wireToState ∘ stateToWire failed")
  | some st =>
    unless encodeGameStateFull st == encodeGameStateFull sampleState do
      throw (IO.userError "stateToWire round-trip bytes differ")
  unless (decodeGameState (encodeGameState emptyWireGameState)).isSome do
    throw (IO.userError "decode empty game state failed")
  let wire := stateToWire sampleState
  unless (decodeGameState (encodeGameState wire)).isSome do
    throw (IO.userError "decodeGameState on encodeGameState wire failed")
  let enc := encodeGameStateFull sampleState
  unless (decodeCard (encodeCard card₁) == some card₁) do
    throw (IO.userError "card round-trip failed")
  unless (decodePlay (encodePlay sampleDiscard) == some sampleDiscard) do
    throw (IO.userError "discard round-trip failed")
  unless (decodePlay (encodePlay samplePlayCard) == some samplePlayCard) do
    throw (IO.userError "playCard round-trip failed")
  match decodeGameState enc with
  | none => throw (IO.userError "decodeGameState failed")
  | some w =>
    unless w.players.length == stdRules.numPlayers do
      throw (IO.userError s!"players {w.players.length}")
    unless w.playedPiles.length == stdRules.maxPiles do
      throw (IO.userError s!"piles {w.playedPiles.length}")
  match decodeGameStateFull enc with
  | none => throw (IO.userError "decodeGameStateFull failed")
  | some st =>
    unless encodeGameStateFull st == enc do
      throw (IO.userError "game state bytes round-trip failed")
  IO.println "ok - proto wire round-trips"

end ProtoWireTests
