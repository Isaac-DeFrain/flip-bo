import { readVarint } from './varint.js';

export type WireField =
  | { fieldNum: number; wireType: 0; varint: bigint }
  | { fieldNum: number; wireType: 1 | 2 | 5; payload?: Buffer };

export function* walkFields(buf: Buffer): Generator<WireField> {
  let i = 0;
  while (i < buf.length) {
    const [key, j] = readVarint(buf, i);
    const fieldNum = Number(key >> 3n);
    const wireType = Number(key & 7n);

    switch (wireType) {
      case 0: {
        const [val, k] = readVarint(buf, j);
        yield { fieldNum, wireType: 0, varint: val };
        i = k;
        break;
      }
      case 2: {
        const [len, k] = readVarint(buf, j);
        const payload = buf.subarray(k, k + Number(len));
        yield { fieldNum, wireType: 2, payload };
        i = k + Number(len);
        break;
      }
      case 1:
        yield { fieldNum, wireType: 1 };
        i = j + 8;
        break;
      case 5:
        yield { fieldNum, wireType: 5 };
        i = j + 4;
        break;
      default:
        throw new Error(`unsupported wire type ${wireType}`);
    }
  }
}
