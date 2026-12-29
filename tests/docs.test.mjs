// The documents may only name files and tests that exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
test('every claim points to code and to a test that exist', () => {
  const tests = ['tests', 'web/tests', 'web/online'].flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.test.mjs')).map(f => read(`${d}/${f}`))).join('\n'), text = read('docs/CLAIMS.md'), rows = text.split('\n').filter(l => /^\| (?!Claim|-)/.test(l) && l.includes('`'));
  assert.ok(rows.length >= 15); for (const r of rows) { const [, , code, names] = r.split('|'); for (const [, f] of code.matchAll(/`([^`]+)`/g)) assert.ok(fs.existsSync(path.join(root, f)), f); const all = [...names.matchAll(/"([^"]+)"/g)]; assert.ok(all.length, r); for (const [, n] of all) assert.ok(tests.includes(`test('${n}'`), n); }
});
test('the map of the code names real files', () => { for (const [f] of read('docs/ARCHITECTURE.md').split('```')[1].matchAll(/(?:src|web|public)\/[\w./]*/g)) assert.ok(fs.existsSync(path.join(root, f)), f); });
test('the version is the same everywhere', () => { assert.match(read('CHANGELOG.md'), new RegExp(`^## ${JSON.parse(read('package.json')).version.replaceAll('.', '\\.')},`, 'm')); });
