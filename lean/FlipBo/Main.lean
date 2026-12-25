import FlipBo.Server

namespace FlipBo

def usage : String :=
  "\n".intercalate [
    "usage: flip-bo-engine serve [--port PORT] [--watch-stdin]",
    "default: 127.0.0.1:0 (ephemeral port, prints ENGINE_PORT on stderr)",
    "  --watch-stdin  exit when stdin closes (e.g. parent process killed)",
  ]

inductive ParseError where
  | missingPortValue
  | unknownArg (s : String)
  | invalidPort (s : String)

def ParseError.message : ParseError → String
  | .missingPortValue => usage
  | .unknownArg unknown => s!"unknown argument: {unknown}\n{usage}"
  | .invalidPort p => s!"invalid port: {p}"

abbrev ParseM := StateT ServeConfig (Except ParseError)

partial def parseServe (args : List String) : ParseM Unit :=
  match args with
  | [] => pure ()
  | "--port" :: p :: rest => do
    match p.toNat? with
    | some n => modify fun c => { c with port := UInt16.ofNat n }; parseServe rest
    | none => throw (ParseError.invalidPort p)
  | "--port" :: [] => throw ParseError.missingPortValue
  | "--watch-stdin" :: rest => do
    modify fun c => { c with watchStdin := true }
    parseServe rest
  | unknown :: _ => throw (ParseError.unknownArg unknown)

def parseServeArgs (args : List String) : Except ParseError ServeConfig :=
  match (parseServe args).run {} with
  | .ok (_, cfg) => .ok cfg
  | .error e => .error e

end FlipBo

open FlipBo in
def main (args : List String) : IO UInt32 := do
  match args with
  | "serve" :: rest =>
    match parseServeArgs rest with
    | .error e =>
      IO.eprintln e.message
      return 1
    | .ok cfg =>
      runServer cfg
  | _ =>
    IO.eprintln usage
    return 1
