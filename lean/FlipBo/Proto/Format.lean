namespace Wire.Format

/-! Low-level protobuf wire helpers (proto3).

    `Decoder` threads a byte offset through `ReaderT ByteArray` with `Except DecodeError`.
    `Encoder` accumulates output in `StateM ByteArray`. Pure `encode*` / `foldFields` / `decodeRepeated`
    wrap the monads for existing call sites. -/

partial def encodeVarint (n : UInt64) : ByteArray :=
  if n < 128 then
    ByteArray.mk #[UInt8.ofNat n.toNat]
  else
    let b := UInt8.ofNat ((n % 128 + 128).toNat)
    ByteArray.append (ByteArray.mk #[b]) (encodeVarint (n / 128))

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

partial def skipField (bs : ByteArray) (i : Nat) (wireType : UInt64) : Option Nat :=
  match wireType with
  | 0 =>
    match decodeVarint bs i with
    | some (_, j) => some j
    | none => none
  | 1 => if i + 8 ≤ bs.size then some (i + 8) else none
  | 2 =>
    match decodeVarint bs i with
    | some (len, k) =>
      let endIdx := k + len.toNat
      if endIdx ≤ bs.size then some endIdx else none
    | none => none
  | 5 => if i + 4 ≤ bs.size then some (i + 4) else none
  | _ => none

def extractSubmessage (bs : ByteArray) (i : Nat) : Option (ByteArray × Nat) :=
  match decodeVarint bs i with
  | some (len, k) =>
    let endIdx := k + len.toNat
    if endIdx ≤ bs.size then some (bs.extract k endIdx, endIdx) else none
  | none => none

inductive DecodeError where
  | truncated
  | badWireType
  | badVarint
  | handlerRejected
deriving Repr

abbrev Decoder := StateT Nat (ReaderT ByteArray (Except DecodeError))

abbrev Encoder := StateM ByteArray

namespace Decoder

open DecodeError

def run (bs : ByteArray) (start : Nat) (d : Decoder α) : Except DecodeError α :=
  match ReaderT.run (StateT.run d start) bs with
  | .ok (a, _) => .ok a
  | .error e => .error e

def runOption (bs : ByteArray) (start : Nat) (d : Decoder α) : Option α :=
  run bs start d |>.toOption

def atEnd : Decoder Bool := do
  let i ← get
  let bs ← readThe ByteArray
  return i ≥ bs.size

def readVarint : Decoder UInt64 := do
  let i ← get
  let bs ← readThe ByteArray
  match decodeVarint bs i with
  | some (n, j) =>
    set j
    return n
  | none =>
    throw DecodeError.badVarint

def readKey : Decoder (UInt64 × UInt64) := do
  let key ← readVarint
  return (key >>> 3, key &&& 7)

partial def skipFieldM : Decoder Unit := do
  let i ← get
  let bs ← readThe ByteArray
  match decodeVarint bs i with
  | none => throw DecodeError.badVarint
  | some (key, j) =>
    let wireType := key &&& 7
    match skipField bs j wireType with
    | some endIdx => set endIdx
    | none => throw DecodeError.truncated

partial def readDelimited : Decoder ByteArray := do
  let len ← readVarint
  let i ← get
  let bs ← readThe ByteArray
  let endIdx := i + len.toNat
  if endIdx > bs.size then
    throw DecodeError.truncated
  set endIdx
  return bs.extract i endIdx

partial def foldFieldsM {σ} (stop : Nat) (init : σ) (handle : σ → UInt64 → UInt64 → ByteArray → Decoder σ) :
    Decoder σ :=
  let rec loop (acc : σ) : Decoder σ := do
    let i ← get
    if i ≥ stop then
      return acc
    let bs ← readThe ByteArray
    match decodeVarint bs i with
    | none => return acc
    | some (key, j) =>
      let fieldNum := key >>> 3
      let wireType := key &&& 7
      if wireType == 2 then
        match extractSubmessage bs j with
        | none => throw DecodeError.truncated
        | some (payload, endIdx) =>
          set endIdx
          let acc' ← handle acc fieldNum wireType payload
          loop acc'
      else
        match skipField bs j wireType with
        | none => throw DecodeError.truncated
        | some endIdx =>
          set endIdx
          let payload :=
            if wireType == 0 then
              bs.extract j endIdx
            else
              ByteArray.empty
          let acc' ← handle acc fieldNum wireType payload
          loop acc'
  loop init

end Decoder

namespace Encoder

def emit (bytes : ByteArray) : Encoder Unit :=
  modify (· ++ bytes)

def emitVarint (n : UInt64) : Encoder Unit :=
  emit (encodeVarint n)

def emitKey (fieldNumber : UInt64) (wireType : UInt64) : Encoder Unit :=
  emitVarint (fieldNumber <<< 3 ||| wireType)

def emitUInt32Field (fieldNumber : UInt64) (n : UInt32) : Encoder Unit := do
  emitKey fieldNumber 0
  emitVarint (UInt64.ofNat n.toNat)

def emitUInt64Field (fieldNumber : UInt64) (n : UInt64) : Encoder Unit := do
  emitKey fieldNumber 0
  emitVarint n

def emitString (fieldNumber : UInt64) (s : String) : Encoder Unit := do
  let utf8 := s.toUTF8
  emitKey fieldNumber 2
  emitVarint (UInt64.ofNat utf8.size)
  emit utf8

def emitSubmessage (fieldNumber : UInt64) (body : ByteArray) : Encoder Unit := do
  emitKey fieldNumber 2
  emitVarint (UInt64.ofNat body.size)
  emit body

def bytes (act : Encoder Unit) : ByteArray :=
  (act.run ByteArray.empty).snd

end Encoder

def encodeKey (fieldNumber : UInt64) (wireType : UInt64) : ByteArray :=
  Encoder.bytes do Encoder.emitVarint (fieldNumber <<< 3 ||| wireType)

def encodeStringField (fieldNumber : UInt64) (s : String) : ByteArray :=
  Encoder.bytes (Encoder.emitString fieldNumber s)

def encodeUInt32Field (fieldNumber : UInt64) (n : UInt32) : ByteArray :=
  Encoder.bytes (Encoder.emitUInt32Field fieldNumber n)

def encodeUInt64Field (fieldNumber : UInt64) (n : UInt64) : ByteArray :=
  Encoder.bytes (Encoder.emitUInt64Field fieldNumber n)

def encodeSubmessage (fieldNumber : UInt64) (body : ByteArray) : ByteArray :=
  Encoder.bytes (Encoder.emitSubmessage fieldNumber body)

def bytesAppend (a b : ByteArray) : ByteArray := a ++ b

/-- Fold protobuf fields in `[start, stop)`. Handler receives delimited payload for wire type 2. -/
partial def foldFields {σ : Type}
    (bs : ByteArray) (start stop : Nat) (init : σ)
    (handle : σ → UInt64 → UInt64 → ByteArray → Option σ) : Option σ :=
  Decoder.runOption bs start do
    set start
    Decoder.foldFieldsM stop init fun acc fieldNum wireType payload =>
      match handle acc fieldNum wireType payload with
      | some acc' => pure acc'
      | none => throw DecodeError.handlerRejected

/-- Lenient repeated decode: bad key or failed `elem` stops the loop and keeps `acc`. -/
partial def decodeRepeated {α} (bs : ByteArray) (fieldNum : UInt64) (elem : ByteArray → Option α) : List α :=
  let rec loop (i : Nat) (acc : List α) : List α :=
    if i ≥ bs.size then
      acc
    else
      match decodeVarint bs i with
      | none => acc
      | some (key, j) =>
        let f := key >>> 3
        let wireType := key &&& 7
        if f == fieldNum && wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            match elem payload with
            | some v => loop endIdx (acc ++ [v])
            | none => acc
          | none => acc
        else
          match skipField bs j wireType with
          | some endIdx => loop endIdx acc
          | none => acc
  loop 0 []

def varintPayloadToUInt64 (payload : ByteArray) : Option UInt64 :=
  if payload.size == 0 then
    some 0
  else
    decodeVarint payload 0 |>.map Prod.fst

def varintPayloadToUInt32 (payload : ByteArray) : Option UInt32 :=
  varintPayloadToUInt64 payload |>.map (fun u => UInt32.ofNat u.toNat)

end Wire.Format