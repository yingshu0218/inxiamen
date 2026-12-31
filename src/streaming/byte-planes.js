// The outer transport header lists disjoint byte ranges in a normal v1
// packet. Unchanged ranges (including its JSON header and alignment) pass
// through verbatim. Restore the original bits before making typed views.
export function decodePlanes(input) {
  const header = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (header.byteLength < 8) throw Error('城市数据包不完整');
  if (header.getUint32(0) !== 0x584d5031) return input; // XMP1 or legacy
  const count = header.getUint32(4, true);
  const start = 8 + 12 * count;
  if (!count || start >= input.length) throw Error('城市数据分段无效');
  const src = input.subarray(start);
  const output = new Uint8Array(src.length);
  let end = 0;
  for (let pos = 8; pos < start; pos += 12) {
    const at = header.getUint32(pos, true);
    const length = header.getUint32(pos + 4, true);
    const stride = header.getUint32(pos + 8, true);
    if (at < end || at + length > src.length || !length || !stride || stride > 32 || length % stride)
      throw Error('城市数据分段越界');
    if (at > end) output.set(src.subarray(end, at), end);
    end = at + length;
    let read = at;
    for (let lane = 0; lane < stride; lane++) {
      let last = 0;
      for (let k = at + lane; k < end; k += stride) output[k] = last += src[read++];
    }
  }
  output.set(src.subarray(end), end);
  return output;
}
