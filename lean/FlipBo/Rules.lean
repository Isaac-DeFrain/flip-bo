structure Rules where
  maxPiles : Nat
  maxHandSize : Nat
  maxCardNumber : Nat
  numPlayers : Nat
  maxPiles_pos : 0 < maxPiles
  maxCardNumber_pos : 0 < maxCardNumber
  numPlayers_pos : 0 < numPlayers
