// The hosted gate and its SDK, against a pretend chain. No internet.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApi } from '../service/api.mjs';
import { GateAgent, GateOwner } from '../sdk/cypherstead.mjs';

const { Gate: G } = globalThis, T = '0x' + '2'.repeat(40), P = '0x' + '3'.repeat(40), ME = '0x' + '1'.repeat(40), tx = n => ({ chainId: 4663, from: ME, to: T, value: '0', data: G.encode('transfer', P, BigInt(n) * 10n ** 6n) });
const chain = { look: async () => ({ kind: 'token', symbol: 'DEMO', decimals: 6 }), rehearse: async () => 'works' }, dirs = [], stops = [];
async function up(limits = { trials: 50, account: 1000, ip: 5000 }) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-')), api = createApi({ dir, chain, limits, trustProxy: true }), s = http.createServer(async (q, r) => { if (!await api.handle(q, r)) r.writeHead(404).end(); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); dirs.push(dir); stops.push(() => { api.stop(); s.close(); s.closeAllConnections(); }); return { dir, api, url: 'http://127.0.0.1:' + s.address().port }; }
const hit = async (u, p, { key, body, method = body ? 'POST' : 'GET', ip } = {}) => { const r = await fetch(u.url + p, { method, headers: { ...(key && { authorization: 'Bearer ' + key }), ...(ip && { 'x-real-ip': ip }) }, ...(body && { body: typeof body === 'string' ? body : JSON.stringify(body) }) }); return { status: r.status, ...await r.json().catch(() => ({})) }; };
let u; before(async () => { u = await up(); }); after(() => { stops.forEach(f => f()); dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })); });
const trial = async (rules = true) => { const t = await hit(u, '/api/v1/trial', { method: 'POST' }), agent = new GateAgent({ key: t.agent_key, url: u.url }), owner = new GateOwner({ key: t.owner_key, url: u.url }); if (rules) { await owner.addToken({ address: T, max: 100, day: 300, auto: 20 }); await owner.addReceiver({ address: P, name: 'Pal' }); } return { t, agent, owner }; };

test('a trial lasts 30 days and only fingerprints of its keys are stored', async () => {
  const { t, owner } = await trial(false), a = await owner.account(); assert.equal(Math.round((a.until - a.started) / 864e5), 30); assert.equal(a.ended, false);
  const id = t.owner_key.split('_')[2], file = fs.readFileSync(path.join(u.dir, 'trials', id, 'account.json'), 'utf8'); for (const k of [t.owner_key, t.agent_key]) assert.ok(!file.includes(k.split('_')[3]));
});
test('ask, approve, use: the whole way with the SDK', async () => {
  const { agent, owner } = await trial(); let signed = 0; assert.equal(await agent.guard(tx(10), 'small-1', () => ++signed), 1);
  const job = agent.guard(tx(60), 'big-1', () => ++signed, { every: 20 }); let w = []; while (!w.length) w = (await owner.gate()).waiting; assert.equal(w[0].info.text, '60 DEMO'); assert.equal(signed, 1); await owner.decide(w[0].id, true); assert.equal(await job, 2);
  await assert.rejects(agent.guard(tx(500), 'huge-1', () => ++signed), e => e.code === 'denied' && /limit/.test(e.message)); assert.equal(signed, 2); await assert.rejects(agent.use(w[0].id, tx(60)), /used/);
  const file = await owner.receipts(); assert.equal((await hit(u, '/api/v1/verify', { body: file })).ok, true); file.receipts[0].body.info.amount = '9'; assert.equal((await hit(u, '/api/v1/verify', { body: file })).why, 'changed');
});
test('an agent key can never do the owner\'s work', async () => {
  const { t, agent, owner } = await trial(), r = await agent.request(tx(60), 'big-1'); assert.equal(r.state, 'waiting');
  for (const [m, p, b] of [['POST', `/requests/${r.id}/decision`, { allow: true }], ['POST', '/gate/tokens', { address: T, max: '1', day: '1' }], ['POST', '/gate/approvals', { on: true }], ['GET', '/gate'], ['GET', '/receipts'], ['DELETE', '/gate/receivers/' + P], ['DELETE', '/account']]) { const x = await hit(u, '/api/v1' + p, { key: t.agent_key, method: m, body: b }); assert.equal(x.status + x.error, '403wrong_key', p); }
  assert.equal((await hit(u, '/api/v1/requests', { key: t.owner_key, body: { transaction: tx(1), request_key: 'aaaa' } })).status, 403); assert.equal((await owner.decide(r.id, false)).state, 'rejected');
});
test('one account cannot see another, and wrong keys are refused', async () => {
  const a = await trial(), b = await trial(), r = await a.agent.request(tx(60), 'big-1'); await assert.rejects(b.agent.status(r.id), e => e.status === 404); await assert.rejects(b.owner.decide(r.id, true), e => e.status === 404);
  for (const k of ['', 'x', a.t.agent_key.slice(0, -1) + (a.t.agent_key.endsWith('0') ? '1' : '0'), a.t.agent_key.replace('agent', 'owner'), 'cs_agent_' + '../'.repeat(5) + '1_' + 'a'.repeat(48)]) assert.equal((await hit(u, '/api/v1/account', { key: k })).status, 401);
});
test('after the trial everything stops except the receipts, then the data goes', async () => {
  const { t, agent, owner } = await trial(), id = t.agent_key.split('_')[2]; await agent.request(tx(1), 'pay-1'); u.api.load(id).info.until = Date.now() - 1;
  await assert.rejects(agent.request(tx(1), 'pay-2'), e => e.code === 'trial_ended'); await assert.rejects(owner.addToken({ address: T, max: 1, day: 1 }), e => e.code === 'trial_ended'); assert.equal((await hit(u, '/mcp', { key: t.agent_key, body: { jsonrpc: '2.0', id: 1, method: 'ping' } })).status, 403); assert.equal((await owner.receipts()).receipts.length, 1);
  u.api.sweep(); assert.ok(fs.existsSync(path.join(u.dir, 'trials', id))); u.api.load(id).info.until = Date.now() - 8 * 864e5; u.api.sweep(); assert.ok(!fs.existsSync(path.join(u.dir, 'trials', id)));
});
test('deleting an account removes its folder', async () => { const { t } = await trial(), id = t.owner_key.split('_')[2]; assert.equal((await hit(u, '/api/v1/account', { key: t.owner_key, method: 'DELETE' })).deleted, true); assert.ok(!fs.existsSync(path.join(u.dir, 'trials', id))); assert.equal((await hit(u, '/api/v1/account', { key: t.owner_key })).status, 401); });
test('MCP works with the agent key and has no approve tool', async () => {
  const { t } = await trial(), say = m => hit(u, '/mcp', { key: t.agent_key, body: { jsonrpc: '2.0', id: 1, ...m } }); assert.deepEqual((await say({ method: 'tools/list' })).result.tools.map(x => x.name), ['gate_check', 'gate_request', 'gate_status', 'gate_use']);
  assert.equal((await say({ method: 'tools/call', params: { name: 'gate_request', arguments: { transaction: tx(5), request_key: 'mcp-1' } } })).result.structuredContent.state, 'allowed'); assert.equal((await hit(u, '/mcp', { key: t.owner_key, body: { jsonrpc: '2.0', id: 1, method: 'ping' } })).status, 403); assert.equal((await hit(u, '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'ping' } })).status, 401);
});
test('the open check needs no key and keeps nothing', async () => {
  const rules = { tokens: [{ address: T, max: '100000000', auto: '20000000' }], receivers: [P] }, v = async (n, r = rules) => (await hit(u, '/api/v1/check', { body: { transaction: tx(n), rules: r } })).verdict, n = fs.readdirSync(path.join(u.dir, 'trials')).length;
  assert.deepEqual([await v(10), await v(50), await v(500), await v(1, {})], ['allow', 'ask', 'deny', 'deny']); assert.equal((await hit(u, '/api/v1/check', { body: { transaction: tx(1), rules: { tokens: [{ address: T, max: '-1' }] } } })).status, 400); assert.equal(fs.readdirSync(path.join(u.dir, 'trials')).length, n);
});
test('bad input gets a clear no', async () => {
  assert.equal((await hit(u, '/api/v1/nope')).status, 404); assert.equal((await hit(u, '/api/v1/trial')).status, 405); assert.equal((await hit(u, '/api/v1/check', { body: '{' })).error, 'bad_json'); assert.equal((await hit(u, '/api/v1/check', { body: '[]'.padEnd(200_000, ' ') })).status, 413); assert.equal((await hit(u, '/api/v1/check', { body: 'null' })).status, 400);
  assert.equal((await hit(u, '/api/v1/verify', { body: { format: 'cypherstead-receipts-1', receipts: [null, 5], key: 'zz', end: {} } })).ok, false);
});
test('limits hold per address, per account and for new trials', async () => {
  const s = await up({ ip: 8, trials: 2, account: 3, accounts: 3 }), go = ip => hit(s, '/api/v1/trial', { method: 'POST', ip }); const t = await go('1.1.1.1'); await go('1.1.1.1'); assert.equal((await go('1.1.1.1')).status, 429); await go('2.2.2.2'); assert.equal((await go('3.3.3.3')).error, 'full');
  let x; for (let i = 0; i < 4; i++) x = await hit(s, '/api/v1/account', { key: t.agent_key, ip: '4.4.4.4' }); assert.equal(x.status, 429); for (let i = 0; i < 9; i++) x = await hit(s, '/api/v1/status', { ip: '5.5.5.5' }); assert.equal(x.status, 429);
});
