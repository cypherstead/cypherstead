// The 3D maker: lines in, a valid .glb out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS_3D, glb, readScene } from '../src/scene.mjs';

const open = b => { const n = b.readUInt32LE(12); return { doc: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n), size: b.readUInt32LE(8), magic: b.toString('latin1', 0, 4), binSize: b.readUInt32LE(20 + n) }; };
const points = (f, i) => { const a = f.doc.accessors[i], o = f.doc.bufferViews[a.bufferView].byteOffset; return Array.from({ length: a.count }, (_, k) => [0, 1, 2].map(j => f.bin.readFloatLE(o + k * 12 + j * 4))); };
test('every shape makes a whole file of the size that was asked for', () => {
  for (const kind of KINDS_3D) {
    const b = glb(`${kind} 1 0.5 -2 2 3 1 #3366cc`), f = open(b), a = f.doc.accessors[0]; assert.equal(f.magic, 'glTF'); assert.equal(f.size, b.length); assert.equal(f.binSize, f.bin.length); assert.equal(f.doc.buffers[0].byteLength, f.bin.length); assert.equal(b.length % 4, 0);
    [[0, 2], [.5, 3.5], [-2.5, -1.5]].forEach(([lo, hi], i) => { assert.ok(Math.abs(a.min[i] - lo) < .03, `${kind} ${a.min}`); assert.ok(Math.abs(a.max[i] - hi) < .03, `${kind} ${a.max}`); });
  }
});
test('faces point outwards and normals have length one', () => {
  for (const kind of KINDS_3D) { const f = open(glb(`${kind} 0 0 0 2 1 3 red 30`)), p = points(f, 0), n = points(f, 1); for (let i = 0; i < p.length; i += 3) { const u = p[i + 1].map((v, j) => v - p[i][j]), w = p[i + 2].map((v, j) => v - p[i][j]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = n[i].map((v, j) => v + n[i + 1][j] + n[i + 2][j]); assert.ok(x[0] * m[0] + x[1] * m[1] + x[2] * m[2] > -1e-6, kind); assert.ok(Math.abs(Math.hypot(...n[i]) - 1) < 1e-4); } }
});
test('it reads what models tend to write, and explains mistakes', () => {
  assert.equal(readScene('```\n# a tree\n- cylinder 0, 0, 0, 0.4, 1, 0.4, brown\nsphere (0 1 0) (2 2 2) #00FF00 45\n```').length, 2);
  for (const [t, e] of [['', /no shapes/], ['dragon 0 0 0 1 1 1 red', /Line 1: the shape/], ['box 0 0 0 1 1', /six numbers/], ['box 0 0 0 1 0 1 red', /above 0/], ['box 0 0 0 1 1 1 shiny', /colour/], ['box 0 0 0 1 1 1 red\n'.repeat(61), /at most 60/]]) assert.throws(() => readScene(t), e);
});
