import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../src/engine.js';
import '../web/tests/samples.js';
const W = globalThis.Cypherstead, S = globalThis.CyphersteadSamples, scam = S[0].examples;

test('gradient matches finite differences', () => {
  const t = W.trainer(S[2].examples, { passes: 3 }); t.pass();
  const m = t.model, batch = t.train.slice(0, 9).map(e => ({ v: W.vector(e.text, m.vocab, m.idf), y: m.labels.indexOf(e.label) }));
  const { gw, gb } = W.lossAndGrad(m, batch), h = 1e-5; let worst = 0;
  const check = (arr, j, g) => { const o = arr[j]; arr[j] = o + h; const a = W.lossAndGrad(m, batch).loss; arr[j] = o - h; const b = W.lossAndGrad(m, batch).loss; arr[j] = o; worst = Math.max(worst, Math.abs((a - b) / (2 * h) - g)); };
  [...gw].filter((_, i) => i % 7 === 0).forEach(([j, g]) => check(m.weights, j, g)); gb.forEach((g, j) => check(m.bias, j, g));
  console.log('  largest gradient difference', worst.toExponential(1)); assert.ok(worst < 1e-8);
});
test('the same seed gives the same model', () => assert.equal(JSON.stringify(W.train(scam).model), JSON.stringify(W.train(scam).model)));
test('test data is never trained on', () => {
  const r = W.train(scam), seen = new Set(r.train.map(e => e.text)); assert.ok(r.test.length >= 10); assert.ok(r.test.every(e => !seen.has(e.text)));
  const vocab = r.model.vocab; assert.ok(!vocab.has('zzz'));
  const used = new Set(scam.map(e => e.text)); assert.ok(globalThis.CyphersteadTests.every(t => !used.has(t[2])));
});
test('better than guessing, averaged over 20 splits', () => {
  for (const s of S.slice(0, 3)) {
    let right = 0, total = 0; for (let seed = 1; seed <= 20; seed++) { const r = W.train(s.examples, { seed }); right += r.score.right; total += r.score.total; }
    const guess = 1 / new Set(s.examples.map(e => e.label)).size; console.log(`  ${s.name}: ${(right / total * 100).toFixed(1)}% (guessing ${(guess * 100).toFixed(0)}%)`); assert.ok(right / total > guess + 0.15);
  }
});
test('the 14 test messages on the page', () => { const m = W.train(scam).model, r = W.evaluate(m, globalThis.CyphersteadTests.map(t => ({ text: t[2], label: t[3] }))); console.log(`  right on ${r.right} of ${r.total}`, r.misses.map(x => x.text)); assert.ok(r.right >= 11); });
test('a correction changes the answer', () => {
  const text = 'Claim your free library card today', before = W.train(scam).model.predict(text); assert.equal(before.label, 'scam');
  assert.equal(W.train([...scam, { text, label: 'safe', taught: true }]).model.predict(text).label, 'safe');
});
test('a corrected label replaces the old example', () => { const c = W.clean([{ text: 'Hi there', label: 'a' }, { text: 'hi there', label: 'b', taught: true }]); assert.equal(c.length, 1); assert.equal(c[0].label, 'b'); });
test('export then import gives the same answers', () => {
  const m = W.train(scam).model, n = W.Model.from(JSON.stringify(m)); for (const e of scam) assert.ok(Math.abs(m.predict(e.text).confidence - n.predict(e.text).confidence) < 1e-3);
});
test('damaged files are refused', () => {
  const d = JSON.parse(JSON.stringify(W.train(scam).model)); assert.throws(() => W.Model.from({ ...d, weights: d.weights.slice(1) })); assert.throws(() => W.Model.from({ ...d, idf: d.idf.map(() => null) })); assert.throws(() => W.Model.from({})); assert.throws(() => W.Model.from('not json'));
});
test('the explanation adds up to the score difference', () => {
  const m = W.train(scam).model, text = 'Claim your prize now', r = m.explain(text), z = m.scores(W.vector(text, m.vocab, m.idf)), i = m.labels.indexOf(r.label);
  assert.ok(Math.abs(r.parts.reduce((a, p) => a + p.push, 0) - ((z[i] - m.bias[i]) - (z[1 - i] - m.bias[1 - i]))) < 1e-9);
});
test('CSV, JSONL and other languages', () => {
  const list = [{ text: 'Hello, "friend"\nline two', label: 'a' }, { text: 'こんにちは 世界', label: 'b' }]; assert.deepEqual(W.readExamples(W.toCSV(list)).map(e => [e.text, e.label]), list.map(e => [e.text, e.label]));
  assert.equal(W.readExamples('{"text":"x","label":"y"}\n{"text":"z","label":"y"}').length, 2); assert.throws(() => W.readExamples('a,b\n1,2')); assert.throws(() => W.readExamples('text,label\n"abc,a'));
});
test('odd input does not break it', () => {
  const m = W.train(scam).model; for (const t of ['', '   ', '😀😀', '__proto__ constructor', 'a'.repeat(20000)]) { const p = m.predict(t); assert.ok(Number.isFinite(p.confidence)); } assert.equal(m.predict('qqqq zzzz').known, 0);
  assert.throws(() => W.train([])); assert.throws(() => W.train([{ text: 'a', label: 'x' }, { text: 'b', label: 'y' }]));
});
test('the cross-check tests every example once', () => {
  const r = W.crossCheck(scam); assert.equal(r.total, W.clean(scam).length); assert.equal(r.folds, 5); assert.equal(r.right + r.misses.length, r.total); assert.ok(r.accuracy > .7); assert.deepEqual(W.crossCheck(scam).rounds, r.rounds);
  const t = [...scam, { text: 'brand new words', label: 'safe', taught: true }]; assert.equal(W.crossCheck(t).total, r.total); assert.throws(() => W.crossCheck(scam.slice(0, 2)), /at least 3/);
});
test('CSV with semicolons and tabs', () => {
  for (const s of [';', '\t', ',']) assert.deepEqual(W.readExamples(`text${s}label\n"a${s} b"${s}x\nc d${s}y\n`).map(e => [e.text, e.label]), [[`a${s} b`, 'x'], ['c d', 'y']]);
});
test('labelling many messages', () => {
  const m = W.train(scam).model, r = W.labelCSV(m, 'id;text;label\n1;"Claim your free prize; now";old\n2;zzqq\n'), l = r.csv.trim().split('\n'); assert.equal(l[0], 'id;text;label;predicted_label;confidence'); assert.match(l[1], /^1;"Claim your free prize; now";old;scam;0\.\d+$/); assert.equal(l[2], '2;zzqq;;not sure;'); assert.equal(r.rows, 2);
  assert.equal(W.labelCSV(m, 'See you at lunch\nClaim your prize').rows, 2); assert.throws(() => W.labelCSV(m, 'a,b\n1,2'), /"text"/); assert.throws(() => W.labelCSV(m, ''), /empty/);
});
test('Chinese is read character by character and shown as words', () => {
  const list = W.readExamples(fs.readFileSync(new URL('./shop-zh.csv', import.meta.url), 'utf8')), r = W.crossCheck(list), m = W.train(list).model; console.log(`  shop-zh: ${r.right} of ${r.total}`); assert.ok(r.accuracy > .6);
  assert.deepEqual(W.words('你好，A店！').map(w => w.key), ['你', '好', 'a', '店', '!']);
  const text = '包裹还没到，太失望了！', x = m.explain(text), z = m.scores(W.vector(text, m.vocab, m.idf)), i = m.labels.indexOf(x.label), rest = m.labels.map((_, j) => j).filter(j => j !== i), gap = z[i] - m.bias[i] - rest.reduce((a, j) => a + z[j] - m.bias[j], 0) / rest.length;
  assert.equal(x.label, '投诉'); assert.ok(x.parts.some(p => p.word.length > 1)); assert.ok(Math.abs(x.parts.reduce((a, p) => a + p.push, 0) - gap) < 1e-9); for (const p of x.parts) assert.equal(text.slice(p.at, p.at + p.word.length), p.word);
});
