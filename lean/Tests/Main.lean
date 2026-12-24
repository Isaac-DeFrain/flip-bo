import Tests.GameSequences
import Tests.ProtoWire

def main : IO Unit := do
  GameSequenceTests.runIO
  ProtoWireTests.runIO
