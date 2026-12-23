import FlipBo.Card
import FlipBo.Game
import FlipBo.Rules

namespace FlipBo

/-! # Production rules (engine / protos) -/

def stdRules : Rules :=
  { maxPiles := 4
    maxHandSize := 5
    maxCardNumber := 12
    numPlayers := 2
    maxPiles_pos := by decide
    maxCardNumber_pos := by decide
    numPlayers_pos := by decide
  }

abbrev Card := _root_.Card stdRules
def maxPiles : Nat := stdRules.maxPiles
def maxHandSize : Nat := stdRules.maxHandSize
def maxCardNumber : Nat := stdRules.maxCardNumber

abbrev Play := Game.Play stdRules
abbrev Player := Game.Player
abbrev PileStacks := Vector (List Card) maxPiles
abbrev State (numPlayers : Nat) := Game.State stdRules numPlayers

namespace Play

def discard (card : Card) : Play := Game.Play.discard card
def playCard (pile : Fin maxPiles) (card : Card) : Play := Game.Play.playCard pile card

end Play

namespace State

def topUpHand {numPlayers} (st : State numPlayers) (player : Player numPlayers) :=
  Game.State.topUpHand st player

def beginTurn {numPlayers} (st : State numPlayers) :=
  Game.State.beginTurn st

def legalPlay {numPlayers} (st : State numPlayers) (p : Play) :=
  Game.State.legalPlay st p

def play {numPlayers} (st : State numPlayers) (p : Play) (hn : 0 < numPlayers) :=
  Game.State.play st p hn

def runPlays {numPlayers} (st : State numPlayers) (hn : 0 < numPlayers) (moves : List Play) :=
  Game.State.runPlays st hn moves

def isLegalPlaySeq {numPlayers} (st : State numPlayers) (hn : 0 < numPlayers) (moves : List Play) :=
  Game.State.isLegalPlaySeq st hn moves

end State

def validPlayOnPile (pile : List Card) (card : Card) : Bool :=
  Game.validPlayOnPile pile card

def handContains (hand : List Card) (card : Card) : Bool :=
  Game.handContains hand card

abbrev LegalStep (numPlayers : Nat) (st : State numPlayers) :=
  Game.LegalStep stdRules numPlayers st

abbrev LegalTrace (numPlayers : Nat) (st : State numPlayers) :=
  Game.LegalTrace stdRules numPlayers st

abbrev Game (numPlayers : Nat) (opening : State numPlayers) :=
  LegalTrace numPlayers opening

end FlipBo
