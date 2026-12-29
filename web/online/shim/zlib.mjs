// Opening and making Word, Excel and PowerPoint files needs raw deflate.
import { Buffer } from './buffer.mjs';
const tree = lens => { const count = new Uint16Array(16), next = new Uint16Array(16), sym = []; for (const l of lens) count[l]++; count[0] = 0; for (let i = 1, c = 0; i < 16; i++) next[i] = c = c + count[i - 1] << 1; const map = new Map(); lens.forEach((l, s) => { if (l) map.set(l << 16 | next[l]++, s); }); return map; };
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const FIX = [tree([...Array(144).fill(8), ...Array(112).fill(9), ...Array(24).fill(7), ...Array(8).fill(8)]), tree(Array(30).fill(5))];
export function inflateRawSync(src, { maxOutputLength = 2 ** 28 } = {}) {
  let at = 0, hold = 0, have = 0, out = new Uint8Array(Math.max(1024, src.length * 4)), n = 0; const bad = () => { throw new Error('This file is damaged.'); };
  const bits = k => { while (have < k) { if (at >= src.length) bad(); hold |= src[at++] << have; have += 8; } const v = hold & (1 << k) - 1; hold >>>= k; have -= k; return v; };
  const read = t => { let c = 0; for (let l = 1; l < 16; l++) { c = c << 1 | bits(1); const s = t.get(l << 16 | c); if (s !== undefined) return s; } return bad(); };
  const room = k => { if (n + k > maxOutputLength) throw new RangeError('That file is too large.'); if (n + k > out.length) { const b = new Uint8Array(Math.max(out.length * 2, n + k)); b.set(out); out = b; } };
  for (let last = 0; !last;) {
    last = bits(1); const type = bits(2); if (type === 3) bad();
    if (type === 0) { hold = have = 0; const len = src[at] | src[at + 1] << 8; at += 4; if (at + len > src.length) bad(); room(len); out.set(src.subarray(at, at + len), n); n += len; at += len; continue; }
    let [lit, dist] = FIX;
    if (type === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0); for (let i = 0; i < nc; i++) cl[ORDER[i]] = bits(3); const ct = tree(cl), all = []; while (all.length < nl + nd) { const s = read(ct); if (s < 16) all.push(s); else { const v = s === 16 ? all.at(-1) ?? bad() : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k--;) all.push(v); } } lit = tree(all.slice(0, nl)); dist = tree(all.slice(nl, nl + nd)); }
    for (;;) { const s = read(lit); if (s < 256) { room(1); out[n++] = s; continue; } if (s === 256) break; if (s > 285) bad(); const len = LB[s - 257] + bits(LX[s - 257]), d = read(dist); if (d > 29) bad(); const back = DB[d] + bits(DX[d]); if (back > n) bad(); room(len); for (let i = 0; i < len; i++, n++) out[n] = out[n - back]; }
  }
  return Buffer.from(out.subarray(0, n));
}
// Valid deflate without squeezing: the files are a little larger and every program opens them.
export function deflateRawSync(src) { const parts = []; let at = 0; do { const p = src.subarray(at, at + 65535); at += p.length; parts.push(Uint8Array.of(at >= src.length ? 1 : 0, p.length & 255, p.length >> 8, ~p.length & 255, ~p.length >> 8 & 255), p); } while (at < src.length); return Buffer.concat(parts); }
export default { inflateRawSync, deflateRawSync };
