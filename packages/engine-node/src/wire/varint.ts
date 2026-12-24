export function encodeVarint(n: number | bigint): Buffer {
  const out: number[] = [];
  let v = BigInt(n);
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  out.push(Number(v));
  return Buffer.from(out);
}

export function readVarint(buf: Buffer, i: number): [bigint, number] {
  let shift = 0n;
  let result = 0n;
  while (i < buf.length) {
    const b = BigInt(buf[i]!);
    i += 1;
    result |= (b & 0x7fn) << shift;
    if ((b & 0x80n) === 0n) {
      return [result, i];
    }
    shift += 7n;
    if (shift > 63n) {
      throw new Error('varint too long');
    }
  }
  throw new Error('truncated varint');
}
