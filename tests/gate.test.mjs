// The gate, against a pretend chain. No internet, no wallet.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../src/store.mjs';
import { createServer } from '../src/server.mjs';
import { Gatekeeper, atomic } from '../src/gate.mjs';
import { available, use } from '../src/tools.mjs';

const { Gate: G } = globalThis, T = '0x' + '2'.repeat(40), ME = '0x' + '1'.repeat(40), PAL = '0x' + '3'.repeat(40), BAD = '0x' + '4'.repeat(40);
const tx = (n, who = PAL, action = 'transfer', more) => ({ chainId: 4663, from: ME, to: T, value: '0', data: G.encode(action, who, BigInt(n) * 10n ** 6n), ...more });
let run = 'works'; const chain = { look: async a => a === T ? { kind: 'token', symbol: 'USDX', decimals: 6 } : { kind: 'wallet' }, rehearse: async () => run };
const dirs = [], home = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-')); dirs.push(d); return new Store(d); };
const make = async () => { const g = new Gatekeeper(home(), chain); await g.addToken({ address: T, max: '100', day: '150', auto: '20' }); await g.addPerson({ address: PAL, name: 'Pal' }); return g; };
let server, base; before(async () => { server = createServer({ store: home(), chain }); await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); server.closeAllConnections(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

test('only plain transfers and approvals can be read', () => {
  assert.deepEqual(G.decode(tx(5)), { chainId: 4663, action: 'transfer', token: T, from: ME, who: PAL, amount: '5000000' });
  const code = t => { try { G.decode(t); return 'ok'; } catch (e) { return e.code; } }, d = tx(5).data;
  assert.equal(code({ ...tx(5), chainId: 1 }), 'chain'); assert.equal(code({ ...tx(5), value: '1' }), 'value'); assert.equal(code({ ...tx(5), value: '-0x1' }), 'value'); assert.equal(code({ ...tx(5), to: '0x1' }), 'address');
  for (const x of [d + '00', d.slice(0, -2), '0x23b872dd' + d.slice(10), d.slice(0, 12) + 'ff' + d.slice(14), '', null]) assert.equal(code({ ...tx(5), data: x }), 'shape'); assert.equal(code(null), 'chain');
});
test('the rules decide, and an empty list lets nothing through', async () => {
  const g = await make(), v = async t => { const r = await g.check(t); return r.verdict + ':' + r.why; };
  assert.equal(await v(tx(20)), 'allow:'); assert.equal(await v(tx(21)), 'ask:auto'); assert.equal(await v(tx(101)), 'deny:max'); assert.equal(await v(tx(5, BAD)), 'deny:stranger'); assert.equal(await v(tx(0)), 'deny:zero');
  assert.equal(await v(tx(5, T)), 'deny:self'); assert.equal(await v(tx(5, '0x' + '0'.repeat(40))), 'deny:nobody'); assert.equal(await v(tx(5, PAL, 'approve')), 'deny:approve');
  await g.approvals(true); assert.equal(await v(tx(5, PAL, 'approve')), 'ask:allowance'); assert.match(await v({ ...tx(1), data: G.encode('approve', PAL, (1n << 256n) - 1n) }), /deny:endless/);
  run = 'fails'; assert.equal(await v(tx(5)), 'deny:fails'); run = 'offline'; assert.equal(await v(tx(5)), 'ask:offline'); run = 'works';
  assert.equal((await new Gatekeeper(home(), chain).check(tx(1))).verdict, 'deny');
});
test('requests in the same moment cannot spend the limit twice, and repeats count once', async () => {
  const g = await make(), all = await Promise.all([...Array(12)].map((_, i) => g.request(tx(20), 'pay-' + i)));
  assert.equal(all.filter(r => r.state === 'allowed').length, 7); assert.deepEqual(all.at(-1).why, ['day']);
  const again = await g.request(tx(20), 'pay-0'); assert.equal(again.id, all[0].id); await assert.rejects(g.request(tx(19), 'pay-0'), /already used/); await assert.rejects(g.request(tx(1), ''), /request_key/);
});
test('the owner decides, and a yes works once for the same bytes only', async () => {
  const g = await make(), r = await g.request(tx(50), 'big-1'); assert.equal(r.state, 'waiting'); await assert.rejects(g.spend(r.id, tx(50)), /waiting/);
  assert.equal((await g.decide(r.id, true)).state, 'allowed'); await assert.rejects(g.decide(r.id, true), /already/); await assert.rejects(g.spend(r.id, tx(51)), /not the transaction/); await assert.rejects(g.spend(r.id, tx(50), 'other'), /cannot be used/);
  assert.equal((await g.spend(r.id, tx(50))).state, 'used'); await assert.rejects(g.spend(r.id, tx(50)), /used/);
  const no = await g.request(tx(60), 'big-2'); assert.equal((await g.decide(no.id, false)).state, 'rejected'); assert.equal(g.used(T), '50000000');
  const late = await g.request(tx(60), 'big-3'); g.find(late.id).until = 1; await assert.rejects(g.decide(late.id, true), /expired/);
  const w = await g.request(tx(60), 'big-4'); await g.drop('people', PAL); assert.equal((await g.decide(w.id, true)).state, 'denied');
});
test('a flood of refused requests cannot push a spent limit out of memory', async () => {
  const g = await make(); for (let i = 0; i < 7; i++) await g.request(tx(20), 'pay-' + i); const d = g.data; for (let i = 0; i < 1500; i++) d.requests.push({ id: 'x' + i, key: 'no-' + i, by: 'agent', at: Date.now(), hash: '', info: null, state: 'denied', why: ['chain'], until: 0 });
  g.save(); assert.ok(g.data.requests.length <= 507); assert.equal(g.used(T), '140000000'); assert.deepEqual((await g.request(tx(20), 'pay-9')).why, ['day']);
});
test('receipts show every kind of tampering', async () => {
  const g = await make(); for (const n of [5, 50, 500]) await g.request(tx(n), 'req-' + n); assert.deepEqual(await g.verify(), { ok: true, count: 3, from: 1, mine: true });
  const copy = async fn => { const f = structuredClone(await g.export()); fn(f); return (await g.verify(f)).why; };
  assert.equal(await copy(f => { f.receipts[0].body.info.amount = '1'; }), 'changed'); assert.equal(await copy(f => { f.receipts.splice(1, 1); }), 'order'); assert.equal(await copy(f => { f.receipts.reverse(); }), 'order');
  assert.equal(await copy(f => { f.receipts.pop(); }), 'missing'); assert.equal(await copy(f => { f.receipts[1].sig = 'a'.repeat(128); }), 'signature'); const other = await make(); assert.equal((await g.verify(await other.export())).mine, false);
  const back = new Gatekeeper(g.store, chain); assert.equal((await back.verify()).ok, true); await back.request(tx(6), 'req-6'); assert.equal((await back.verify()).count, 4);
});
test('amounts are exact', () => { assert.equal(atomic('1,000.5', 6), '1000500000'); assert.equal(atomic('0.1', 18), '1' + '0'.repeat(17)); for (const x of ['', '-1', '1e3', '0.1234567']) assert.throws(() => atomic(x, 6)); });
test('limits must make sense', async () => { const g = await make(); await assert.rejects(g.addToken({ address: T, max: '10', day: '5', auto: '0' }), /24-hour/); await assert.rejects(g.addToken({ address: T, max: '10', day: '50', auto: '11' }), /without asking/); await assert.rejects(g.addToken({ address: BAD, max: '1', day: '1' }), /no token/); });

const page = b => fetch(base + '/api/gate', { method: 'POST', headers: { 'x-cypherstead': '1', 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const rpc = (key, m, more) => fetch(base + '/mcp', { method: 'POST', headers: { ...(key && { authorization: 'Bearer ' + key }), 'content-type': 'application/json', ...more }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...m }) });
test('other agents need the key, get four tools, and can never approve', async () => {
  assert.equal((await rpc('', { method: 'ping' })).status, 401); const { token } = await page({ action: 'connect' }); assert.equal((await rpc(token + 'x', { method: 'ping' })).status, 401); assert.equal((await rpc(token, { method: 'ping' }, { origin: 'https://evil.example' })).status, 403);
  await page({ action: 'token', address: T, max: '100', day: '150', auto: '20' }); await page({ action: 'person', address: PAL, name: 'Pal' });
  const say = async (method, params) => (await rpc(token, { method, params })).json(), call = (name, args) => say('tools/call', { name, arguments: args });
  assert.equal((await say('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion, '2025-06-18'); assert.equal((await fetch(base + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' })).status, 202);
  assert.deepEqual((await say('tools/list')).result.tools.map(t => t.name), ['gate_check', 'gate_request', 'gate_status', 'gate_use']); assert.equal((await call('gate_decide', {})).error.code, -32602); assert.equal((await call('constructor', {})).error.code, -32602);
  const r = (await call('gate_request', { transaction: tx(50), request_key: 'mcp-1' })).result.structuredContent; assert.equal(r.state, 'waiting'); assert.equal((await call('gate_use', { id: r.id, transaction: tx(50) })).result.isError, true);
  await page({ action: 'decide', id: r.id, ok: true }); assert.equal((await call('gate_use', { id: r.id, transaction: tx(50) })).result.structuredContent.state, 'used'); assert.equal((await call('gate_check', {})).result.structuredContent.verdict, 'deny');
  assert.equal((await fetch(base + '/api/gate', { headers: { authorization: 'Bearer ' + token, 'sec-fetch-site': 'cross-site' } })).status, 403); assert.ok(!JSON.stringify(await (await fetch(base + '/api/gate')).json()).includes(token));
  let s; for (let i = 0; i < 60; i++) s = (await rpc(token, { method: 'ping' })).status; assert.equal(s, 429); await page({ action: 'disconnect' }); assert.equal((await rpc(token, { method: 'ping' })).status, 401);
});
test('the built-in assistant can check, only when chain is on', async () => {
  const gate = await make(), names = tools => available({ tools, folder: '' }).map(t => t.function.name); assert.ok(!names({}).includes('check_transaction')); assert.ok(names({ chain: true }).includes('check_transaction'));
  const r = await use('check_transaction', { token: T, data: tx(500).data, from: ME }, { gate, allowed: new Set(['check_transaction']) }, () => false); assert.match(r.text, /500 USDX.*denied.*over the limit/);
});
