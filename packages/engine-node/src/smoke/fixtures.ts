import { encodeErrorResponse } from '../wire/protoBytes.js';

/** Matches `FlipBo.Rules.stdRules.numPlayers`. */
export const STD_NUM_PLAYERS = 2;

export type SmokeWireCase = {
  name: string;
  request: Buffer;
  response: Buffer;
};

/** Golden wire bytes for basic engine RPCs (no TS codegen on the wire). */
export const smokeWireCases: SmokeWireCase[] = [
  {
    name: 'ping',
    request: Buffer.from([0x0a, 0x00]),
    response: Buffer.concat([Buffer.from([0x0a, 0x06, 0x0a, 0x04]), Buffer.from('pong')]),
  },
  {
    name: 'game rules',
    request: Buffer.from([0x12, 0x00]),
    response: Buffer.from([
      0x12, 0x0c, 0x0a, 0x0a, 0x08, 0x0c, 0x10, 0x04, 0x18, 0x05, 0x20, 0x02, 0x28, 0x19,
    ]),
  },
  {
    name: 'unknown field -> bad_request',
    request: Buffer.from([0x08, 0x01]),
    response: encodeErrorResponse('bad_request', 'unrecognized or empty request'),
  },
];
