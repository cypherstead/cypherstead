// The part of Node's Buffer the app uses, on top of Uint8Array.
const enc = new TextEncoder();
export class Buffer extends Uint8Array {
  static get [Symbol.species]() { return Buffer; }
  static from(v, e = 'utf8') {
    if (typeof v !== 'string') return v instanceof ArrayBuffer ? new Buffer(v) : (b => (b.set(v), b))(new Buffer(v.length));
    if (e === 'hex') { const b = new Buffer(v.length >> 1); for (let i = 0; i < b.length; i++) { const n = parseInt(v.slice(i * 2, i * 2 + 2), 16); if (Number.isNaN(n)) return b.slice(0, i); b[i] = n; } return b; }
    if (e === 'base64') { const s = atob(v), b = new Buffer(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b; }
    return Buffer.from(enc.encode(v));
  }
  static alloc(n) { return new Buffer(n); }
  static byteLength(s) { return typeof s === 'string' ? enc.encode(s).length : s.length; }
  static concat(list) { const b = new Buffer(list.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of list) { b.set(x, at); at += x.length; } return b; }
  toString(e = 'utf8', from = 0, to = this.length) {
    const p = this.subarray(from, to);
    if (e === 'hex') return Array.from(p, x => x.toString(16).padStart(2, '0')).join('');
    if (e === 'base64' || e === 'latin1') { let s = ''; for (let i = 0; i < p.length; i += 8192) s += String.fromCharCode.apply(null, p.subarray(i, i + 8192)); return e === 'latin1' ? s : btoa(s); }
    return new TextDecoder(e === 'utf16le' ? 'utf-16le' : 'utf-8', { ignoreBOM: true }).decode(p);
  }
  get v() { return new DataView(this.buffer, this.byteOffset, this.byteLength); }
  readUInt16LE(a) { return this.v.getUint16(a, true); } readUInt32LE(a) { return this.v.getUint32(a, true); } readUInt32BE(a) { return this.v.getUint32(a); }
  writeUInt16LE(n, a) { this.v.setUint16(a, n, true); return a + 2; } writeUInt32LE(n, a) { this.v.setUint32(a, n, true); return a + 4; }
}
