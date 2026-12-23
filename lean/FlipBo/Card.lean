import FlipBo.Rules

inductive Card.Sign where
  | Pos | Neg
deriving Repr, DecidableEq, BEq

structure Card (rules : Rules) where
  sign : Card.Sign
  number : Fin rules.maxCardNumber
deriving Repr, DecidableEq, BEq

def Card.natNumber {rules} (c : Card rules) : Nat :=
  c.number.val + 1

def Card.Sign.opposite : Card.Sign → Card.Sign
  | .Pos => .Neg
  | .Neg => .Pos
