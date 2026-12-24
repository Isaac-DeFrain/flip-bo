import { once } from 'node:events';
import net from 'node:net';

import { fromBinary, toBinary } from '@bufbuild/protobuf';

import type { Request, Response } from './gen/flip_bo/engine/v1/engine_pb.js';
import { RequestSchema, ResponseSchema } from './gen/flip_bo/engine/v1/engine_pb.js';
import { createFrameReader, encodeFrame } from './frame.js';
import { parseEngineAddr } from './parseEngineAddr.js';

export type EngineConnection = {
  call: (request: Request) => Promise<Response>;
  callRaw: (requestBytes: Uint8Array) => Promise<Buffer>;
  /** Write length-prefixed frame(s); payload is protobuf only (not already framed). */
  writeRaw: (requestBytes: Uint8Array) => void;
  /** Write bytes already length-prefixed (e.g. several frames concatenated). */
  writeFramed: (framedBytes: Uint8Array) => void;
  readRawFrame: () => Promise<Buffer>;
  readRawFrames: (count: number) => Promise<Buffer[]>;
  close: () => void;
};

/** Persistent framed TCP client (one connection, many RPCs). */
export async function connectEngine(addr?: string): Promise<EngineConnection> {
  const { host, port } = parseEngineAddr(addr);
  const socket = net.connect(port, host);
  await once(socket, 'connect');
  const reader = createFrameReader(socket);

  const callRaw = async (requestBytes: Uint8Array): Promise<Buffer> => {
    socket.write(encodeFrame(requestBytes));
    return reader.readFrame();
  };

  return {
    async call(request: Request): Promise<Response> {
      const payload = await callRaw(toBinary(RequestSchema, request));
      return fromBinary(ResponseSchema, payload);
    },
    callRaw,
    writeRaw(requestBytes: Uint8Array) {
      socket.write(encodeFrame(requestBytes));
    },
    writeFramed(framedBytes: Uint8Array) {
      socket.write(framedBytes);
    },
    readRawFrame: () => reader.readFrame(),
    readRawFrames: (count: number) => reader.readFrames(count),
    close() {
      socket.end();
    },
  };
}

/** One-shot RPC: connect, round-trip, close. */
export async function callEngine(
  request: Request | Uint8Array,
  options?: { addr?: string },
): Promise<Response> {
  const conn = await connectEngine(options?.addr);
  try {
    if (request instanceof Uint8Array) {
      const payload = await conn.callRaw(request);
      return fromBinary(ResponseSchema, payload);
    }
    return await conn.call(request);
  } finally {
    conn.close();
  }
}
