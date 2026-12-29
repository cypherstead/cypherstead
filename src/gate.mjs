// The gate in the app: rules, requests, approvals and receipts. It never holds a wallet key and never sends anything to the chain.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import './gate.js';
import { units } from './chain.mjs';

const { Gate: G } = globalThis;
const HOUR = 3600_000, WAIT = 15 * 60_000, LIFE = 10 * 60_000, KEEP = 5000, HOLDS = ['waiting', 'allowed', 'used'];
const fail = (m, status = 400) => Object.assign(new Error(m), { status });
const sha = t => createHash('sha256').update(t).digest();
export const WHY = {
  chain: 'It is not for Robinhood Chain (chain ID 4663).', address: 'An address is missing or not valid.', value: 'It also carries ETH.', shape: 'It is not a plain token transfer or approval.',
  token: 'This token is not on your list.', stranger: 'The receiver is not on your list.', nobody: 'The receiver is the zero address, so the tokens would be lost.', self: 'It sends the token to its own contract, where it would be stuck.', zero: 'The amount is zero.',
  endless: 'It would give unlimited access to this token.', approve: 'Token approvals are off in your rules.', allowance: 'It lets someone else spend this token.', max: 'It is over the limit for one transaction.', day: 'It would go over the 24-hour limit.', auto: 'It is above the amount that may pass without asking.',
  fails: 'A test run on Robinhood Chain shows it would fail.', offline: 'Robinhood Chain did not answer, so the test run is missing.',
};
export const reasons = l => l.map(c => WHY[c] || c).join(' ');
// "12.5" with 6 decimals -> "12500000". Exact, never through a float.
export function atomic(v, decimals) {
  const m = /^(\d{1,40})(?:\.(\d+))?$/.exec(String(v ?? '').replace(/[,\s]/g, '')); if (!m) throw fail('Give an amount, for example 25 or 0.5.');
  const f = (m[2] || '').replace(/0+$/, ''); if (f.length > decimals) throw fail(`This token has only ${decimals} decimals.`); return BigInt(m[1] + f.padEnd(decimals, '0')).toString();
}

export class Gatekeeper {
  constructor(store, chain, { keep = KEEP } = {}) { this.keep = keep; this.store = store; this.chain = chain; this.line = Promise.resolve(); this.hits = []; }
  get data() { return this.cache ??= { rules: { tokens: [], people: [], approve: false }, requests: [], receipts: [], token: '', ...this.store.read('gate.json', {}) }; }
  // Requests that still count toward a 24-hour limit are never dropped, however many others come in.
  counts = r => HOLDS.includes(r.state) && r.at > Date.now() - 24 * HOUR;
  save() { const d = this.data, cut = d.requests.length - 500; if (cut > 0) d.requests = d.requests.filter((r, i) => i >= cut || this.counts(r)); d.receipts = d.receipts.slice(-this.keep); this.store.write('gate.json', d); }
  // One at a time. Two requests in the same moment can never spend the same allowance twice.
  turn(fn) { const run = this.line.then(async () => { try { return await fn(); } catch (e) { this.cache = null; throw e; } }); this.line = run.catch(() => {}); return run; }
  async keys() {
    if (this.pair) return this.pair;
    let k = this.store.read('gate-key.json', null);
    if (!k) { const p = await G.keys(); k = this.store.write('gate-key.json', { private: await crypto.subtle.exportKey('jwk', p.privateKey), public: await G.publicHex(p.publicKey) }); }
    return this.pair = { private: await crypto.subtle.importKey('jwk', k.private, { name: 'Ed25519' }, false, ['sign']), public: k.public };
  }
  async note(event, r, why = []) {
    const { private: key } = await this.keys(), d = this.data;
    d.receipts.push(await G.seal(key, d.receipts.at(-1), { v: 1, at: Date.now(), event, id: r.id, by: r.by, tx: r.hash, ...(r.info && { info: r.info }), why }));
  }
  async sweep() { for (const r of this.data.requests) if ((r.state === 'waiting' || r.state === 'allowed') && Date.now() > r.until) { r.state = 'expired'; await this.note('expired', r); } }
  used(token, except) { const since = Date.now() - 24 * HOUR; return this.data.requests.filter(r => r.id !== except && r.info?.token === token && r.at > since && this.counts(r)).reduce((s, r) => s + BigInt(r.info.amount), 0n).toString(); }
  async weigh(tx, except) {
    let info; try { info = G.decode(tx); } catch (e) { if (!e.code || !WHY[e.code]) throw e; return { verdict: 'deny', why: [e.code] }; }
    const out = { info, ...G.judge(info, this.data.rules, this.used(info.token, except)) };
    if (out.verdict !== 'deny') { const run = await this.chain.rehearse(G.envelope(info)); if (run === 'fails') return { info, verdict: 'deny', why: ['fails'] }; if (run === 'offline') return { info, verdict: 'ask', why: [...out.why, 'offline'] }; }
    return out;
  }
  // What a person reads: names and normal numbers where the rules know them.
  show(info) {
    if (!info) return null; const { rules } = this.data, t = rules.tokens.find(x => x.address === info.token), p = rules.people.find(x => x.address === info.who);
    return { ...info, text: t ? `${units(info.amount, t.decimals, 18)} ${t.symbol}` : `${info.amount} units of an unlisted token`, name: p?.name || '' };
  }
  view1 = r => ({ id: r.id, at: r.at, by: r.by, state: r.state, why: r.why, until: r.until, hash: r.hash, info: this.show(r.info) });
  check(tx) { return this.turn(async () => { await this.sweep(); const w = await this.weigh(tx); return { ...w, info: this.show(w.info) }; }); }
  request(tx, key, by = 'agent') {
    return this.turn(async () => {
      key = String(key ?? '').trim(); if (!/^[\w.:-]{4,100}$/.test(key)) throw fail('Give a request_key of 4 to 100 letters, numbers or - _ . : so a repeat is not counted twice.');
      const clean = { chainId: tx?.chainId ?? null, from: tx?.from ?? null, to: tx?.to ?? null, data: String(tx?.data ?? '').slice(0, 2000), value: String(tx?.value ?? '0').slice(0, 100) };
      await this.sweep(); const w = await this.weigh(clean), hash = await G.hash(w.info ? G.envelope(w.info) : clean), old = this.data.requests.find(r => r.key === key && r.by === by);
      if (old) { if (old.hash !== hash) throw fail('This request_key was already used for another transaction.', 409); this.save(); return this.view1(old); }
      if (this.data.requests.filter(this.counts).length >= 1000) throw fail('Too many requests in the last 24 hours.', 429);
      const state = { allow: 'allowed', ask: 'waiting', deny: 'denied' }[w.verdict], at = Date.now(), r = { id: randomUUID(), key, by, at, hash, info: w.info || null, state, why: w.why, until: state === 'allowed' ? at + LIFE : state === 'waiting' ? at + WAIT : 0 };
      this.data.requests.push(r); await this.note(state, r, w.why); this.save(); return this.view1(r);
    });
  }
  find(id) { const r = this.data.requests.find(x => x.id === id); if (!r) throw fail('There is no such request.', 404); return r; }
  status(id) { return this.turn(async () => { await this.sweep(); this.save(); return this.view1(this.find(id)); }); }
  // Only the page can call this. There is no tool for it, so no agent can approve its own request.
  decide(id, yes) {
    return this.turn(async () => {
      await this.sweep(); const r = this.find(id); if (r.state !== 'waiting') { this.save(); throw fail(r.state === 'expired' ? 'That request has expired.' : 'That request is already decided.', 409); }
      if (yes) { const w = await this.weigh(G.envelope(r.info), r.id); if (w.verdict === 'deny') { r.state = 'denied'; r.why = w.why; await this.note('denied', r, w.why); this.save(); return this.view1(r); } r.state = 'allowed'; r.until = Date.now() + LIFE; await this.note('approved', r); }
      else { r.state = 'rejected'; await this.note('rejected', r); }
      this.save(); return this.view1(r);
    });
  }
  // A yes counts once, for exactly these bytes, for ten minutes.
  spend(id, tx, by = 'agent') {
    return this.turn(async () => {
      await this.sweep(); const r = this.find(id); let same = false; try { same = await G.hash(G.envelope(G.decode(tx))) === r.hash; } catch {}
      if (r.state !== 'allowed' || r.by !== by) { this.save(); throw fail(`This request is ${r.state}, so it cannot be used.`, 409); } if (!same) throw fail('This is not the transaction that was allowed.', 409);
      r.state = 'used'; await this.note('used', r); this.save(); return this.view1(r);
    });
  }
  async addToken(b) {
    const a = G.address(String(b.address ?? '').trim()); if (!a) throw fail('Give the full token address, 0x and 40 characters.');
    const old = this.data.rules.tokens.find(t => t.address === a), t = old || await this.chain.look(a); if (!old && t.kind !== 'token') throw fail('There is no token at that address on Robinhood Chain.');
    const max = atomic(b.max, t.decimals), day = atomic(b.day, t.decimals), auto = atomic(b.auto || '0', t.decimals);
    if (max === '0') throw fail('The limit for one transaction must be more than zero.'); if (BigInt(day) < BigInt(max)) throw fail('The 24-hour limit cannot be below the limit for one transaction.'); if (BigInt(auto) > BigInt(max)) throw fail('The amount without asking cannot be above the limit for one transaction.');
    return this.turn(() => { const { rules } = this.data, list = rules.tokens.filter(x => x.address !== a); if (list.length >= 50) throw fail('Up to 50 tokens.'); rules.tokens = [...list, { address: a, symbol: t.symbol, decimals: t.decimals, max, day, auto }]; this.save(); });
  }
  addPerson(b) {
    const a = G.address(String(b.address ?? '').trim()), name = String(b.name ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, 40); if (!a) throw fail('Give the full address, 0x and 40 characters.'); if (!name) throw fail('Give a name.');
    return this.turn(() => { const { rules } = this.data, list = rules.people.filter(x => x.address !== a); if (list.length >= 200) throw fail('Up to 200 addresses.'); rules.people = [...list, { address: a, name }]; this.save(); });
  }
  change(fn) { return this.turn(() => { fn(this.data); this.save(); }); }
  drop(kind, a) { if (!['tokens', 'people'].includes(kind)) throw fail('Bad request.'); return this.change(d => { d.rules[kind] = d.rules[kind].filter(x => x.address !== a); }); }
  approvals(on) { return this.change(d => { d.rules.approve = on === true; }); }
  // The key for other agents. Shown once; only its fingerprint is kept.
  async connect() { const t = 'gate_' + randomBytes(24).toString('hex'); await this.change(d => { d.token = sha(t).toString('hex'); }); return { token: t }; }
  disconnect() { return this.change(d => { d.token = ''; }); }
  knows(header) { const t = /^Bearer (\S+)$/i.exec(header || '')?.[1], have = this.data.token; return !!t && !!have && timingSafeEqual(sha(t), Buffer.from(have, 'hex')); }
  busy() { const now = Date.now(); this.hits = this.hits.filter(t => now - t < 60_000); if (this.hits.length >= 60) return true; this.hits.push(now); return false; }
  async view() {
    const { public: key } = await this.keys();
    return this.turn(async () => {
      await this.sweep(); this.save(); const d = this.data, n = v => t => units(t[v], t.decimals, 18);
      return { key, connected: !!d.token, rules: { approve: d.rules.approve, people: d.rules.people, tokens: d.rules.tokens.map(t => ({ address: t.address, symbol: t.symbol, max: n('max')(t), day: n('day')(t), auto: n('auto')(t), used: units(this.used(t.address), t.decimals, 18) })) },
        waiting: d.requests.filter(r => r.state === 'waiting').map(this.view1), receipts: d.receipts.slice(-30).reverse().map(r => ({ n: r.body.n, at: r.body.at, event: r.body.event, by: r.body.by, why: r.body.why, hash: r.hash, info: this.show(r.body.info) })), total: d.receipts.length };
    });
  }
  async export() { const k = await this.keys(); return this.turn(async () => ({ format: 'cypherstead-receipts-1', key: k.public, receipts: this.data.receipts, end: await G.head(k.private, this.data.receipts, Date.now()) })); }
  async verify(file) {
    const k = await this.keys(), f = file ?? await this.export(); if (f?.format !== 'cypherstead-receipts-1' || !Array.isArray(f.receipts) || f.receipts.length > KEEP || !f.end) throw fail('This is not a Cypherstead receipt file.');
    return { ...await G.verify(f.receipts, f.key, f.end), mine: f.key === k.public };
  }
}

/* ---------- the door for other agents: Model Context Protocol over HTTP ---------- */
const TX = { type: 'object', description: 'The raw unsigned transaction.', properties: { chainId: { type: 'integer', description: 'Always 4663.' }, from: { type: 'string' }, to: { type: 'string', description: 'The token contract.' }, data: { type: 'string', description: '0x calldata, 68 bytes: transfer(address,uint256) or approve(address,uint256).' }, value: { type: 'string', description: 'Always "0".' } }, required: ['chainId', 'from', 'to', 'data'] };
const ID = { type: 'string', description: 'The id from gate_request.' }, tool = (name, description, properties, readOnlyHint) => ({ name, description, inputSchema: { type: 'object', properties, required: Object.keys(properties) }, annotations: { readOnlyHint, destructiveHint: false, openWorldHint: false } });
export const MCP_TOOLS = [
  tool('gate_check', 'Read a token transaction and see what the owner\'s rules say about it. Changes nothing.', { transaction: TX }, true),
  tool('gate_request', 'Ask the owner\'s gate to let a transaction through. The answer is allowed, waiting (the owner decides in Cypherstead) or denied. Do this before signing anything.', { transaction: TX, request_key: { type: 'string', description: 'Your own unique name for this payment. Send the same one again if you repeat the call.' } }, false),
  tool('gate_status', 'See whether a request is still waiting, allowed, rejected, expired or used.', { id: ID }, true),
  tool('gate_use', 'Use up an allowed request right before signing. Works once, only for the same transaction, within ten minutes.', { id: ID, transaction: TX }, false),
];
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export async function mcp(gate, m) {
  const ok = result => ({ jsonrpc: '2.0', id: m.id, result }), no = (code, message) => ({ jsonrpc: '2.0', id: m?.id ?? null, error: { code, message } });
  if (!m || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return no(-32600, 'Send one JSON-RPC 2.0 message.');
  if (m.id === undefined) return null;
  if (m.method === 'initialize') return ok({ protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'cypherstead-gate', version: '0.1.0' }, instructions: 'Call gate_request before you sign a token transaction on Robinhood Chain. Sign only when gate_use succeeds. Only the owner can approve a waiting request.' });
  if (m.method === 'ping') return ok({}); if (m.method === 'tools/list') return ok({ tools: MCP_TOOLS });
  if (m.method !== 'tools/call') return no(-32601, 'Unknown method.');
  const a = m.params?.arguments || {}, run = { gate_check: () => gate.check(a.transaction), gate_request: () => gate.request(a.transaction, a.request_key), gate_status: () => gate.status(a.id), gate_use: () => gate.spend(a.id, a.transaction) }, name = m.params?.name;
  if (!Object.hasOwn(run, name)) return no(-32602, 'Unknown tool.');
  try { const r = await run[name](), o = { ...r, reasons: (r.why || []).map(c => WHY[c] || c) }; return ok({ content: [{ type: 'text', text: JSON.stringify(o) }], structuredContent: o }); }
  catch (e) { return ok({ content: [{ type: 'text', text: e.status ? e.message : 'The gate could not do that.' }], isError: true }); }
}
