// The Cypherstead Engine as a scam check. It learns from the samples plus whatever the user corrects.
import fs from 'node:fs';
import './engine.js';

const { Cypherstead } = globalThis;
export class Scam {
  constructor(store) {
    this.store = store;
    this.base = ['scam-en.csv', 'scam-zh.csv'].flatMap(f => Cypherstead.readExamples(fs.readFileSync(new URL('./samples/' + f, import.meta.url), 'utf8')));
    this.learn();
  }
  learn() {
    const taught = this.store.read('scam-taught.json', []).map(e => ({ ...e, taught: true }));
    const r = Cypherstead.train([...this.base, ...taught]);
    this.model = r.model; this.score = { right: r.score.right, total: r.score.total }; this.taught = taught.length;
  }
  check(text) {
    const r = this.model.explain(String(text ?? '').slice(0, 5000));
    return { label: r.label, confidence: r.confidence, known: r.known, words: r.parts.filter(p => p.push > 0 && /\p{L}/u.test(p.word)).sort((a, b) => b.push - a.push).slice(0, 4).map(p => p.word), parts: r.parts.slice(0, 200).map(({ word, push }) => ({ word, push: +push.toFixed(3) })) };
  }
  // A round of quick answers: one write, one time learning.
  teachAll(answers) {
    const good = (Array.isArray(answers) ? answers : []).slice(0, 40).map(a => ({ text: String(a?.text ?? '').trim().slice(0, 5000), label: a?.label })).filter(a => a.text && ['scam', 'safe'].includes(a.label)); if (!good.length) throw new Error('Give a message and a label.');
    const texts = new Set(good.map(a => a.text)); this.store.write('scam-taught.json', [...this.store.read('scam-taught.json', []).filter(e => !texts.has(e.text)), ...good].slice(-500)); this.learn(); return { taught: this.taught };
  }
  forget() { this.store.write('scam-taught.json', []); this.learn(); return { taught: 0 }; }
  teach(text, label) {
    const t = String(text ?? '').trim().slice(0, 5000);
    if (!t || !['scam', 'safe'].includes(label)) throw new Error('Give a message and a label.');
    const list = this.store.read('scam-taught.json', []).filter(e => e.text !== t);
    this.store.write('scam-taught.json', [...list, { text: t, label }].slice(-500)); this.learn();
    return this.check(t);
  }
}
