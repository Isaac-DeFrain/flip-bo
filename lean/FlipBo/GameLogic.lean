namespace FlipBo

inductive Suit where
  | hearts
  | diamonds
  | clubs
  | spades
  deriving Repr, DecidableEq

inductive Rank where
  | ace | two | three | four | five | six | seven | eight | nine | ten
  | jack | queen | king
  deriving Repr, DecidableEq

structure Card where
  suit : Suit
  rank : Rank
  deriving Repr, DecidableEq

structure GameState where
  handSize : Nat
  deriving Repr

def deckSize : Nat :=
  52

/-- Smoke rule: a play is legal while the player still holds cards. -/
def legalPlay (st : GameState) : Bool :=
  st.handSize > 0

theorem deckSize_positive : deckSize > 0 := by
  decide

theorem deckSize_eq_fifty_two : deckSize = 52 := by
  rfl

end FlipBo