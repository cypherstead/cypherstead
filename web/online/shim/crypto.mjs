// The calls the app makes to node:crypto, written out because the browser only has slow, asynchronous versions.
import { Buffer } from './buffer.mjs';
const bytes = v => typeof v === 'string' ? Buffer.from(v) : v, rot = (x, n) => (x >>> n) | (x << (32 - n));
const K = [], H0 = []; { const root = (n, p) => { const f = n ** (1 / p); return ((f - Math.floor(f)) * 2 ** 32) | 0; }; for (let n = 2; K.length < 64; n++) { let ok = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { ok = false; break; } if (ok) { if (H0.length < 8) H0.push(root(n, 2)); K.push(root(n, 3)); } } }
export function sha256(m) {
  const n = m.length, size = (n + 72) & ~63, p = new Uint8Array(size), v = new DataView(p.buffer), h = Int32Array.from(H0), w = new Int32Array(64); p.set(m); p[n] = 128; v.setUint32(size - 8, Math.floor(n / 2 ** 29)); v.setUint32(size - 4, n << 3);
  for (let o = 0; o < size; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) { const t = (k + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, u = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; k = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0; }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  const out = new Buffer(32); h.forEach((x, i) => out.v.setInt32(i * 4, x)); return out;
}
const hmac = (key, m) => { let k = bytes(key); if (k.length > 64) k = sha256(k); const a = new Uint8Array(64 + m.length).fill(0x36, 0, 64), b = new Uint8Array(96).fill(0x5c, 0, 64); for (let i = 0; i < k.length; i++) { a[i] ^= k[i]; b[i] ^= k[i]; } a.set(m, 64); b.set(sha256(a), 64); return sha256(b); };
const need = (n, w) => { if (n !== w) throw new Error('Not supported: ' + n); }, sum = run => { const parts = []; return { update(x) { parts.push(Buffer.from(bytes(x))); return this; }, digest(e) { const d = run(Buffer.concat(parts)); return e ? d.toString(e) : d; } }; };
export const createHash = n => { need(n, 'sha256'); return sum(sha256); };
export const createHmac = (n, key) => { need(n, 'sha256'); return sum(m => hmac(key, m)); };
export const randomBytes = n => crypto.getRandomValues(new Buffer(n));
export const randomUUID = () => crypto.randomUUID();
export function timingSafeEqual(a, b) { if (a.length !== b.length) throw new RangeError('Lengths differ.'); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }

/* scrypt, for turning the passcode into a key */
const pbkdf2 = (pass, salt, len) => { const out = new Buffer(len), s = new Uint8Array(salt.length + 4); s.set(salt); for (let i = 1, at = 0; at < len; i++, at += 32) { new DataView(s.buffer).setUint32(salt.length, i); out.set(hmac(pass, s).subarray(0, Math.min(32, len - at)), at); } return out; };
const X = new Uint32Array(16);
function salsa(b) {
  X.set(b); let [a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, aa, ab, ac, ad, ae, af] = X, t;
  for (let i = 0; i < 4; i++) {
    t = a0 + ac; a4 ^= t << 7 | t >>> 25; t = a4 + a0; a8 ^= t << 9 | t >>> 23; t = a8 + a4; ac ^= t << 13 | t >>> 19; t = ac + a8; a0 ^= t << 18 | t >>> 14;
    t = a5 + a1; a9 ^= t << 7 | t >>> 25; t = a9 + a5; ad ^= t << 9 | t >>> 23; t = ad + a9; a1 ^= t << 13 | t >>> 19; t = a1 + ad; a5 ^= t << 18 | t >>> 14;
    t = aa + a6; ae ^= t << 7 | t >>> 25; t = ae + aa; a2 ^= t << 9 | t >>> 23; t = a2 + ae; a6 ^= t << 13 | t >>> 19; t = a6 + a2; aa ^= t << 18 | t >>> 14;
    t = af + ab; a3 ^= t << 7 | t >>> 25; t = a3 + af; a7 ^= t << 9 | t >>> 23; t = a7 + a3; ab ^= t << 13 | t >>> 19; t = ab + a7; af ^= t << 18 | t >>> 14;
    t = a0 + a3; a1 ^= t << 7 | t >>> 25; t = a1 + a0; a2 ^= t << 9 | t >>> 23; t = a2 + a1; a3 ^= t << 13 | t >>> 19; t = a3 + a2; a0 ^= t << 18 | t >>> 14;
    t = a5 + a4; a6 ^= t << 7 | t >>> 25; t = a6 + a5; a7 ^= t << 9 | t >>> 23; t = a7 + a6; a4 ^= t << 13 | t >>> 19; t = a4 + a7; a5 ^= t << 18 | t >>> 14;
    t = aa + a9; ab ^= t << 7 | t >>> 25; t = ab + aa; a8 ^= t << 9 | t >>> 23; t = a8 + ab; a9 ^= t << 13 | t >>> 19; t = a9 + a8; aa ^= t << 18 | t >>> 14;
    t = af + ae; ac ^= t << 7 | t >>> 25; t = ac + af; ad ^= t << 9 | t >>> 23; t = ad + ac; ae ^= t << 13 | t >>> 19; t = ae + ad; af ^= t << 18 | t >>> 14;
  }
  b[0] += a0; b[1] += a1; b[2] += a2; b[3] += a3; b[4] += a4; b[5] += a5; b[6] += a6; b[7] += a7; b[8] += a8; b[9] += a9; b[10] += aa; b[11] += ab; b[12] += ac; b[13] += ad; b[14] += ae; b[15] += af;
}
export function scrypt(pass, salt, len, { N, r, p }, done) {
  setTimeout(() => {
    try {
      if (p !== 1) throw new Error('Not supported.');
      const pw = bytes(pass), b = pbkdf2(pw, salt, 128 * r), w = 32 * r, x = new Uint32Array(w), V = new Uint32Array(N * w), y = new Uint32Array(w), t = new Uint32Array(16);
      for (let i = 0; i < w; i++) x[i] = b.readUInt32LE(i * 4);
      const mix = () => { t.set(x.subarray(w - 16)); for (let i = 0; i < 2 * r; i++) { for (let k = 0; k < 16; k++) t[k] ^= x[i * 16 + k]; salsa(t); y.set(t, (i >> 1) * 16 + (i & 1) * r * 16); } x.set(y); };
      for (let i = 0; i < N; i++) { V.set(x, i * w); mix(); }
      for (let i = 0; i < N; i++) { const j = (x[w - 16] & (N - 1)) * w; for (let k = 0; k < w; k++) x[k] ^= V[j + k]; mix(); }
      for (let i = 0; i < w; i++) b.writeUInt32LE(x[i], i * 4); done(null, pbkdf2(pw, b, len));
    } catch (e) { done(e); }
  }, 20);
}

/* AES-256-GCM, for the saved keys */
const SB = new Uint8Array(256); { let p = 1, q = 1; do { p ^= (p << 1) ^ (p & 128 ? 0x11b : 0); p &= 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const r = n => (q << n | q >> (8 - n)) & 255; SB[p] = q ^ r(1) ^ r(2) ^ r(3) ^ r(4) ^ 0x63; } while (p !== 1); SB[0] = 0x63; }
const x2 = a => (a << 1 ^ (a & 128 ? 0x1b : 0)) & 255;
function expand(key) { const w = new Uint8Array(240); w.set(key); let rc = 1; for (let i = 32; i < 240; i += 4) { let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]]; if (i % 32 === 0) { t = [SB[t[1]] ^ rc, SB[t[2]], SB[t[3]], SB[t[0]]]; rc = x2(rc); } else if (i % 32 === 16) t = t.map(x => SB[x]); for (let k = 0; k < 4; k++) w[i + k] = w[i - 32 + k] ^ t[k]; } return w; }
function block(w, m) {
  let s = m.map((x, i) => x ^ w[i]);
  for (let r = 1; r <= 14; r++) { const t = new Uint8Array(16); for (let i = 0; i < 16; i++) t[i] = SB[s[(i + (i % 4) * 4) % 16]]; if (r < 14) for (let c = 0; c < 16; c += 4) { const [a, b, d, e] = t.subarray(c, c + 4), all = a ^ b ^ d ^ e; t[c] ^= all ^ x2(a ^ b); t[c + 1] ^= all ^ x2(b ^ d); t[c + 2] ^= all ^ x2(d ^ e); t[c + 3] ^= all ^ x2(e ^ a); } s = t.map((x, i) => x ^ w[r * 16 + i]); }
  return s;
}
function gcm(key, iv, data, encrypt) {
  if (key.length !== 32 || iv.length !== 12) throw new Error('Not supported.');
  const w = expand(key), h = block(w, new Uint8Array(16)), big = b => b.reduce((n, x) => n << 8n | BigInt(x), 0n), H = big(h), ctr = new Uint8Array(16), out = new Buffer(data.length), v = new DataView(ctr.buffer); ctr.set(iv); v.setUint32(12, 1); const first = block(w, ctr);
  for (let i = 0, n = 2; i < data.length; i += 16, n++) { v.setUint32(12, n); const k = block(w, ctr); for (let j = 0; j < 16 && i + j < data.length; j++) out[i + j] = data[i + j] ^ k[j]; }
  const c = encrypt ? out : data, mul = x => { let z = 0n, y = H; for (let i = 127n; i >= 0n; i--) { if (x >> i & 1n) z ^= y; y = y & 1n ? y >> 1n ^ 0xe1n << 120n : y >> 1n; } return z; };
  let g = 0n; for (let i = 0; i < c.length; i += 16) { const p = new Uint8Array(16); p.set(c.subarray(i, i + 16)); g = mul(g ^ big(p)); } g = mul(g ^ BigInt(c.length * 8)) ^ big(first);
  return { out, tag: Buffer.from(g.toString(16).padStart(32, '0'), 'hex') };
}
const cipher = (n, key, iv, enc) => { need(n, 'aes-256-gcm'); const parts = []; let tag; return { update(d, e) { parts.push(typeof d === 'string' ? Buffer.from(d, e) : d); return new Buffer(0); }, final() { const r = gcm(key, iv, Buffer.concat(parts), enc); if (!enc && (!tag || !timingSafeEqual(tag, r.tag))) throw new Error('Unsupported state or unable to authenticate data'); tag = r.tag; return r.out; }, getAuthTag: () => tag, setAuthTag(t) { tag = t; } }; };
export const createCipheriv = (n, k, iv) => cipher(n, k, iv, true), createDecipheriv = (n, k, iv) => cipher(n, k, iv, false);
