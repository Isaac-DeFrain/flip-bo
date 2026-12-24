import type { Socket } from 'node:net';

const FRAME_HEADER_SIZE = 4;

export function encodeFrame(payload: Uint8Array): Buffer {
  const header = Buffer.alloc(FRAME_HEADER_SIZE);
  header.writeUInt32BE(payload.length);
  return Buffer.concat([header, Buffer.from(payload)]);
}

type FrameReader = {
  readFrame: () => Promise<Buffer>;
  readFrames: (count: number) => Promise<Buffer[]>;
};

/** One framed-read pump per TCP connection. */
export function createFrameReader(socket: Socket): FrameReader {
  let buf = Buffer.alloc(0);
  const waiters: {
    resolve: (frame: Buffer) => void;
    reject: (err: Error) => void;
  }[] = [];
  let closed = false;

  const failWaiters = (err: Error) => {
    while (waiters.length > 0) {
      waiters.shift()?.reject(err);
    }
  };

  const tryDrain = () => {
    while (waiters.length > 0 && buf.length >= FRAME_HEADER_SIZE) {
      const len = buf.readUInt32BE(0);
      if (buf.length < FRAME_HEADER_SIZE + len) {
        return;
      }

      const payload = buf.subarray(FRAME_HEADER_SIZE, FRAME_HEADER_SIZE + len);
      buf = buf.subarray(FRAME_HEADER_SIZE + len);
      waiters.shift()?.resolve(payload);
    }

    if (closed && waiters.length > 0) {
      failWaiters(new Error('connection closed before frame'));
    }
  };

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    tryDrain();
  });

  socket.on('end', () => {
    closed = true;
    tryDrain();
  });

  socket.on('error', (err) => {
    closed = true;
    failWaiters(err instanceof Error ? err : new Error(String(err)));
  });

  const readFrame = () =>
    new Promise<Buffer>((resolve, reject) => {
      waiters.push({ resolve, reject });
      tryDrain();
    });

  const readFrames = async (count: number) => {
    const out: Buffer[] = [];
    for (let i = 0; i < count; i += 1) {
      out.push(await readFrame());
    }

    return out;
  };

  return { readFrame, readFrames };
}
