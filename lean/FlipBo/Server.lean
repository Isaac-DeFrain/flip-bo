import Std.Async
import Std.Async.TCP

import FlipBo.Proto.Wire

namespace FlipBo

structure ServeConfig where
  port : UInt16 := 0
  watchStdin : Bool := false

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

/-! `ConnM` keeps unread bytes in state; disconnect or malformed input becomes `failure`. -/

abbrev ConnM := ReaderT TCP.Socket.Client (StateT ByteArray (OptionT Async))

namespace ConnM

def failure : ConnM α :=
  ReaderT.mk fun _ => StateT.mk fun _ => OptionT.mk (pure none)

def lift (act : Async α) : ConnM α :=
  OptionT.lift act

def readChunk (maxBytes : Nat) : ConnM ByteArray := do
  let client ← readThe TCP.Socket.Client
  match (← lift (client.recv? (UInt64.ofNat maxBytes))) with
  | none => failure
  | some bytes =>
    if bytes.size == 0 then
      failure
    else
      return bytes

partial def readUntil (want : Nat) : ConnM Unit := do
  let buf ← get
  if buf.size ≥ want then
    return ()
  let chunk ← readChunk 4096
  set (buf ++ chunk)
  readUntil want

def readFrame : ConnM ByteArray := do
  readUntil 4
  let buf ← get
  let len := (uint32BE buf 0).toNat
  if len == 0 || len > maxFrameSize then
    failure
  let total := 4 + len
  readUntil total
  let full ← get
  let payload := full.extract 4 total
  let rest := full.extract total full.size
  set rest
  return payload

def writeFrame (payload : ByteArray) : ConnM Unit := do
  let client ← readThe TCP.Socket.Client
  let hdr := bytesBE (UInt32.ofNat payload.size)
  lift (client.send (hdr ++ payload))

partial def serveLoop : ConnM Unit := do
  let payload ← readFrame
  let req := decodeRequest payload
  let resp := handleRequest req
  writeFrame (encodeResponse resp)
  serveLoop

def run (client : TCP.Socket.Client) (act : ConnM Unit) : Async Unit := do
  match ← OptionT.run (StateT.run (ReaderT.run act client) ByteArray.empty) with
  | none => pure ()
  | some _ => pure ()

end ConnM

/-- Handle framed requests until the client disconnects or sends a malformed frame. -/
def serveClient (client : TCP.Socket.Client) : Async Unit := do
  try
    ConnM.run client ConnM.serveLoop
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

partial def drainStdin (stdin : IO.FS.Stream) : IO Unit := do
  let buf ← stdin.read 4096
  if buf.isEmpty then
    IO.Process.exit 0
  else
    drainStdin stdin

def startStdinWatcher : IO Unit := do
  drainStdin (← IO.getStdin)

/-- Bind loopback; `port` 0 picks an ephemeral port. Logs `ENGINE_PORT=<n>` on stderr. -/
def runServer (cfg : ServeConfig) : IO UInt32 := do
  if cfg.watchStdin then
    discard <| IO.asTask startStdinWatcher
  Async.block do
    let server ← TCP.Socket.Server.mk
    let v4 : SocketAddress :=
      .v4 { addr := IPv4Addr.ofParts 127 0 0 1, port := cfg.port }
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
