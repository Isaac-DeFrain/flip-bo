import Std.Async
import Std.Async.TCP

import FlipBo.Proto.Wire

namespace FlipBo

open Std.Async
open Std.Net
open FlipBo.Proto

def maxFrameSize : Nat := 1024 * 1024

def uint32BE (bs : ByteArray) (i : Nat) : UInt32 :=
  (UInt32.ofNat (bs.get! i).toNat) <<< 24 |||
  (UInt32.ofNat (bs.get! (i + 1)).toNat) <<< 16 |||
  (UInt32.ofNat (bs.get! (i + 2)).toNat) <<< 8 |||
  UInt32.ofNat (bs.get! (i + 3)).toNat

def bytesBE (n : UInt32) : ByteArray :=
  ByteArray.mk #[
    (n >>> 24).toUInt8,
    (n >>> 16).toUInt8,
    (n >>> 8).toUInt8,
    n.toUInt8
  ]

partial def readUntil (client : TCP.Socket.Client) (want : Nat) (acc : ByteArray) : Async (Option ByteArray) := do
  if acc.size ≥ want then
    return some acc
  let chunk ← client.recv? 4096
  match chunk with
  | none => return none
  | some bytes =>
    if bytes.size == 0 then
      return none
    readUntil client want (acc ++ bytes)

/-- Read one frame starting from already-buffered bytes `buf`.
Returns the payload and any bytes received past the end of the frame. -/
def readFrame (client : TCP.Socket.Client) (buf : ByteArray) : Async (Option (ByteArray × ByteArray)) := do
  match (← readUntil client 4 buf) with
  | none => return none
  | some hdr =>
    let len := (uint32BE hdr 0).toNat
    if len == 0 || len > maxFrameSize then
      return none
    let total := 4 + len
    match (← readUntil client total hdr) with
    | none => return none
    | some full => return some (full.extract 4 total, full.extract total full.size)

def writeFrame (client : TCP.Socket.Client) (payload : ByteArray) : Async Unit := do
  let hdr := bytesBE (UInt32.ofNat payload.size)
  client.send (hdr ++ payload)

partial def serveFrames (client : TCP.Socket.Client) (buf : ByteArray) : Async Unit := do
  match (← readFrame client buf) with
  | none => pure ()
  | some (payload, rest) =>
    let req := decodeRequest payload
    let resp := handleRequest req
    writeFrame client (encodeResponse resp)
    serveFrames client rest

/-- Handle framed requests until the client disconnects or sends a malformed frame. -/
def serveClient (client : TCP.Socket.Client) : Async Unit := do
  try
    serveFrames client ByteArray.empty
  catch _ =>
    pure ()
  TCP.Socket.Client.shutdown client

partial def acceptForever (server : TCP.Socket.Server) : Async Unit := do
  let client ← server.accept
  serveClient client
  acceptForever server

def socketAddressPort (addr : SocketAddress) : Option UInt16 :=
  match addr with
  | .v4 sa => some sa.port
  | .v6 sa => some sa.port

/-- Bind loopback; `port` 0 picks an ephemeral port. Logs `ENGINE_PORT=<n>` on stderr. -/
def runServer (hostPort : UInt16) : IO UInt32 := do
  Async.block do
    let server ← TCP.Socket.Server.mk
    let v4 : SocketAddress :=
      .v4 { addr := IPv4Addr.ofParts 127 0 0 1, port := hostPort }
    server.bind v4
    server.listen 32
    match socketAddressPort (← server.getSockName) with
    | none =>
      IO.eprintln "failed to read bound port"
      return 1
    | some port =>
      IO.eprintln s!"ENGINE_PORT={port}"
      acceptForever server
      return 0

end FlipBo
