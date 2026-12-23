namespace FlipBo

inductive Sign where
  | Pos | Neg
  deriving Repr, DecidableEq

inductive Number where
  | one | two | three | four | five | six | seven | eight | nine | ten
  | eleven | twelve
  deriving Repr, DecidableEq

structure Card where
  sign : Sign
  number : Number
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
