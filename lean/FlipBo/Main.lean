import FlipBo.Server

namespace FlipBo

def usage : String :=
  "\n".intercalate [
    "usage: flip-bo-engine serve [--port PORT]",
    "default: 127.0.0.1:0 (ephemeral port, prints ENGINE_PORT on stderr)",
  ]

inductive ParseError where
  | missingPortValue
  | unknownArg (s : String)
  | invalidPort (s : String)

partial def parseServe (args : List String) (port : UInt16) : Except ParseError UInt16 :=
  match args with
  | [] => .ok port
  | "--port" :: p :: rest =>
    match p.toNat? with
    | some n => parseServe rest (UInt16.ofNat n)
    | none => .error (.invalidPort p)
  | "--port" :: [] => .error .missingPortValue
  | unknown :: _ => .error (.unknownArg unknown)

end FlipBo

open FlipBo in
def main (args : List String) : IO UInt32 := do
  match args with
  | "serve" :: rest =>
    match parseServe rest 0 with
    | .error (.unknownArg unknown) =>
      IO.eprintln s!"unknown argument: {unknown}"
      IO.eprintln usage
      return 1
    | .error (.invalidPort p) =>
      IO.eprintln s!"invalid port: {p}"
      return 1
    | .error .missingPortValue =>
      IO.eprintln usage
      return 1
    | .ok port =>
      runServer port
  | _ =>
    IO.eprintln usage
    return 1
