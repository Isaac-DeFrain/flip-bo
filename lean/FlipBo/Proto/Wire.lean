import FlipBo.Game
import FlipBo.Rules

namespace FlipBo.Proto

open Game Rules

/-! Minimal protobuf wire helpers for smoke RPCs (proto3). -/

partial def encodeVarint (n : UInt64) : ByteArray :=
  if n < 128 then
    ByteArray.mk #[UInt8.ofNat n.toNat]
  else
    let b := UInt8.ofNat ((n % 128 + 128).toNat)
    ByteArray.append (encodeVarint (n / 128)) (ByteArray.mk #[b])

partial def decodeVarint (bs : ByteArray) (i : Nat) : Option (UInt64 × Nat) :=
  let rec loop (shift : UInt64) (i : Nat) (acc : UInt64) : Option (UInt64 × Nat) :=
    if i < bs.size then
      let b := bs.get! i
      let acc' := acc + ((UInt64.ofNat (b.toNat % 128)) <<< shift)
      if b.toNat < 128 then
        some (acc', i + 1)
      else
        loop (shift + 7) (i + 1) acc'
    else
      none
  loop 0 i 0

def encodeKey (fieldNumber : UInt64) (wireType : UInt64) : ByteArray :=
  encodeVarint (fieldNumber <<< 3 ||| wireType)

def encodeStringField (fieldNumber : UInt64) (s : String) : ByteArray :=
  let utf8 := s.toUTF8
  encodeKey fieldNumber 2 ++ encodeVarint (UInt64.ofNat utf8.size) ++ utf8

def encodeUInt32Field (fieldNumber : UInt64) (n : UInt32) : ByteArray :=
  encodeKey fieldNumber 0 ++ encodeVarint (UInt64.ofNat n.toNat)

def encodeSubmessage (fieldNumber : UInt64) (body : ByteArray) : ByteArray :=
  encodeKey fieldNumber 2 ++ encodeVarint (UInt64.ofNat body.size) ++ body

inductive Request where
  | ping
  | gameRules
  | unknown
  deriving Repr

inductive Response where
  | ping (message : String)
  | gameRules (rules : UInt32 × UInt32 × UInt32 × UInt32 × UInt32)
  | error (code message : String)
  deriving Repr

def encodeRules (maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize : UInt32) : ByteArray :=
  encodeUInt32Field 1 maxCardNumber ++
    encodeUInt32Field 2 maxPiles ++
    encodeUInt32Field 3 maxHandSize ++
    encodeUInt32Field 4 numPlayers ++
    encodeUInt32Field 5 maxPlayerDeckSize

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
          match decodeVarint bs j with
          | none => found
          | some (len, k) =>
            let endIdx := k + len.toNat
            let next :=
              if fieldNum == 1 then Request.ping
              else if fieldNum == 2 then Request.gameRules
              else found
            loop endIdx next
        else
          loop (j + 1) found
  loop 0 Request.unknown

def encodeResponse (resp : Response) : ByteArray :=
  match resp with
  | .ping msg =>
    let body := encodeStringField 1 msg
    encodeSubmessage 1 body
  | .gameRules (maxCardNumber, maxPiles, maxHandSize, numPlayers, maxPlayerDeckSize) =>
    let rulesBody := encodeRules maxCardNumber maxPiles maxHandSize numPlayers maxPlayerDeckSize
    let body := encodeSubmessage 1 rulesBody
    encodeSubmessage 2 body
  | .error code msg =>
    let body := encodeStringField 1 code ++ encodeStringField 2 msg
    encodeSubmessage 3 body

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
  | .unknown => .error "bad_request" "unrecognized or empty request"

end FlipBo.Proto
