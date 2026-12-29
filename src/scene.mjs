// A small 3D maker. The model writes one shape per line, this turns the lines into a real .glb file. No library.
const MAX = 60, NAMED = { red: 'd8392b', orange: 'e65416', yellow: 'f2c230', green: '3f9b4f', blue: '3f6cf0', purple: '7a56d8', pink: 'ec7fa9', brown: '7b4f2e', white: 'f5f5f5', grey: '8b9099', gray: '8b9099', black: '22252b', beige: 'd8d6c9', gold: 'd9a441', silver: 'b9bec7' };
const round = (n, at, f) => { const out = []; for (let i = 0; i < n; i++) out.push(f(i / n * Math.PI * 2, (i + 1) / n * Math.PI * 2)); return out.flat(); };
// Every shape is one unit wide, high and deep, and stands on the floor. A corner is [x, y, z, normal x, y, z].
const quad = (a, b, c, d) => [a, b, c, a, c, d];
const UNIT = {
  box() { const out = []; for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) { const p = (s, t) => [0, 1, 2].map(i => (n[i] + u[i] * s + v[i] * t) / 2 + (i === 1 ? .5 : 0)).concat(n); out.push(...quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1))); } return out; },
  ball() { const p = (a, b) => { const n = [Math.sin(b) * Math.cos(a), -Math.cos(b), Math.sin(b) * Math.sin(a)]; return [n[0] / 2, n[1] / 2 + .5, n[2] / 2, ...n]; }, out = []; for (let j = 0; j < 12; j++) out.push(...round(20, 0, (a, b) => { const lo = j / 12 * Math.PI, hi = (j + 1) / 12 * Math.PI, q = [p(a, lo), p(a, hi), p(b, hi), p(b, lo)]; return j === 0 ? [q[0], q[1], q[2]] : j === 11 ? [q[0], q[1], q[3]] : quad(...q); })); return out; },
  tube(top) { const k = Math.hypot(1, .5 - top), s = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) / k, (.5 - top) / k, Math.sin(a) / k], f = (a, r, y, n) => [Math.cos(a) * r, y, Math.sin(a) * r, 0, n, 0]; return round(28, 0, (a, b) => [...(top ? quad(s(a, .5, 0), s(a, top, 1), s(b, top, 1), s(b, .5, 0)) : [s(a, .5, 0), s(a, 0, 1), s(b, .5, 0)]), [0, 0, 0, 0, -1, 0], f(a, .5, 0, -1), f(b, .5, 0, -1), ...(top ? [[0, 1, 0, 0, 1, 0], f(b, top, 1, 1), f(a, top, 1, 1)] : [])]); },
  cylinder() { return UNIT.tube(.5); }, cone() { return UNIT.tube(0); },
  ring() { const p = (a, b) => { const r = .36 + .14 * Math.cos(b); return [r * Math.cos(a), .5 + .5 * Math.sin(b), r * Math.sin(a), Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]; }, out = []; for (let j = 0; j < 12; j++) { const lo = j / 12 * Math.PI * 2, hi = (j + 1) / 12 * Math.PI * 2; out.push(...round(28, 0, (a, b) => quad(p(a, lo), p(a, hi), p(b, hi), p(b, lo)))); } return out; },
};
export const KINDS_3D = ['box', 'ball', 'cylinder', 'cone', 'ring'];
const ALSO = { cube: 'box', sphere: 'ball', torus: 'ring', tube: 'cylinder' };

// "box 0 0 0 2 1 1 orange 45": kind, place (x, floor height, z), size (wide, high, deep), colour, turn in degrees.
export function readScene(text) {
  const shapes = [];
  String(text ?? '').split('\n').forEach((raw, i) => {
    const line = raw.replace(/[,()[\]]/g, ' ').trim(); if (!line || /^(#(?![0-9a-f]{6}\b)|\/\/|```)/i.test(line)) return;
    const bits = line.replace(/^[-*]\s+/, '').split(/\s+/), kind = ALSO[bits[0].toLowerCase()] || bits[0].toLowerCase(), n = bits.slice(1, 7).map(Number), colour = (bits[7] || 'grey').toLowerCase().replace('#', ''), hex = NAMED[colour] || colour, turn = Number(bits[8] ?? 0);
    const wrong = !KINDS_3D.includes(kind) ? `the shape must be one of ${KINDS_3D.join(', ')}` : n.length < 6 || n.some(v => !Number.isFinite(v)) ? 'it needs six numbers: x y z wide high deep' : n.slice(0, 3).some(v => Math.abs(v) > 100) || n.slice(3).some(v => v <= 0 || v > 100) ? 'numbers must stay under 100 and sizes above 0' : !/^[0-9a-f]{6}$/.test(hex) ? 'the colour must be a name or #rrggbb' : !Number.isFinite(turn) ? 'the turn must be a number' : '';
    if (wrong) throw new Error(`Line ${i + 1}: ${wrong}.`);
    shapes.push({ kind, at: n.slice(0, 3), size: n.slice(3), hex, turn });
  });
  if (!shapes.length) throw new Error('The scene has no shapes.'); if (shapes.length > MAX) throw new Error(`Use at most ${MAX} shapes.`); return shapes;
}
const light = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };   // glTF keeps colours in linear light.

// The .glb format: a 12 byte head, the description as JSON, then the numbers.
export function glb(text) {
  const colours = new Map();
  for (const s of readScene(text)) {
    const list = colours.get(s.hex) || colours.set(s.hex, []).get(s.hex), t = s.turn * Math.PI / 180, c = Math.cos(t), d = Math.sin(t);
    for (const [x, y, z, nx, ny, nz] of UNIT[s.kind]()) { const X = x * s.size[0], Z = z * s.size[2], a = nx / s.size[0], b = ny / s.size[1], e = nz / s.size[2], k = Math.hypot(a, b, e) || 1; list.push([X * c + Z * d + s.at[0], y * s.size[1] + s.at[1], Z * c - X * d + s.at[2], (a * c + e * d) / k, b / k, (e * c - a * d) / k]); }
  }
  const views = [], accessors = [], materials = [], primitives = [], parts = []; let at = 0;
  for (const [hex, list] of colours) {
    const lo = [0, 1, 2].map(i => list.reduce((m, p) => Math.min(m, Math.fround(p[i])), Infinity)), hi = [0, 1, 2].map(i => list.reduce((m, p) => Math.max(m, Math.fround(p[i])), -Infinity)), spots = [];
    for (const from of [0, 3]) { const b = Buffer.alloc(list.length * 12), v = new DataView(b.buffer, b.byteOffset, b.length); list.forEach((p, i) => { for (let j = 0; j < 3; j++) v.setFloat32(i * 12 + j * 4, p[from + j], true); }); views.push({ buffer: 0, byteOffset: at, byteLength: b.length, target: 34962 }); accessors.push({ bufferView: views.length - 1, componentType: 5126, count: list.length, type: 'VEC3', ...(from === 0 && { min: lo, max: hi }) }); spots.push(accessors.length - 1); parts.push(b); at += b.length; }
    materials.push({ pbrMetallicRoughness: { baseColorFactor: [0, 2, 4].map(i => +light(parseInt(hex.slice(i, i + 2), 16)).toFixed(5)).concat(1), metallicFactor: 0, roughnessFactor: .8 } }); primitives.push({ attributes: { POSITION: spots[0], NORMAL: spots[1] }, material: materials.length - 1 });
  }
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'Cypherstead' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives }], materials, accessors, bufferViews: views, buffers: [{ byteLength: at }] })), pad = Buffer.alloc((4 - json.length % 4) % 4).fill(32), bin = Buffer.concat(parts), chunk = (n, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(type, 4); return b; }, size = 28 + json.length + pad.length + bin.length, head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(size, 8);
  return Buffer.concat([head, chunk(json.length + pad.length, 0x4e4f534a), json, pad, chunk(bin.length, 0x004e4942), bin]);
}
