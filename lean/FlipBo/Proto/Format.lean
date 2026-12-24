namespace Wire.Format

/-! Low-level protobuf wire helpers (proto3). -/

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

def encodeKey (fieldNumber : UInt64) (wireType : UInt64) : ByteArray :=
  encodeVarint (fieldNumber <<< 3 ||| wireType)

def encodeStringField (fieldNumber : UInt64) (s : String) : ByteArray :=
  let utf8 := s.toUTF8
  encodeKey fieldNumber 2 ++ encodeVarint (UInt64.ofNat utf8.size) ++ utf8

def encodeUInt32Field (fieldNumber : UInt64) (n : UInt32) : ByteArray :=
  encodeKey fieldNumber 0 ++ encodeVarint (UInt64.ofNat n.toNat)

def encodeUInt64Field (fieldNumber : UInt64) (n : UInt64) : ByteArray :=
  encodeKey fieldNumber 0 ++ encodeVarint n

def encodeSubmessage (fieldNumber : UInt64) (body : ByteArray) : ByteArray :=
  encodeKey fieldNumber 2 ++ encodeVarint (UInt64.ofNat body.size) ++ body

def bytesAppend (a b : ByteArray) : ByteArray := a ++ b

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

/-- Fold protobuf fields in `[start, stop)`. Handler receives delimited payload for wire type 2. -/
partial def foldFields {σ : Type}
    (bs : ByteArray) (start stop : Nat) (init : σ)
    (handle : σ → UInt64 → UInt64 → ByteArray → Option σ) : Option σ :=
  let rec loop (i : Nat) (acc : σ) : Option σ :=
    if i ≥ stop then
      some acc
  else
      match decodeVarint bs i with
      | none => some acc
      | some (key, j) =>
        let fieldNum := key >>> 3
        let wireType := key &&& 7
        if wireType == 2 then
          match extractSubmessage bs j with
          | some (payload, endIdx) =>
            match handle acc fieldNum wireType payload with
            | some acc' => loop endIdx acc'
            | none => none
          | none => none
        else
          match skipField bs j wireType with
          | some endIdx =>
            let payload :=
              if wireType == 0 then
                bs.extract j endIdx
              else
                ByteArray.empty
            match handle acc fieldNum wireType payload with
            | some acc' => loop endIdx acc'
            | none => none
          | none => none
  loop start init

def varintPayloadToUInt64 (payload : ByteArray) : Option UInt64 :=
  if payload.size == 0 then
    some 0
  else
    decodeVarint payload 0 |>.map Prod.fst

def varintPayloadToUInt32 (payload : ByteArray) : Option UInt32 :=
  varintPayloadToUInt64 payload |>.map (fun u => UInt32.ofNat u.toNat)

end Wire.Format
