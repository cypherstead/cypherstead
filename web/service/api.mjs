// The hosted gate: REST and MCP for agents that do not run on the owner's PC. It holds no wallet key and sends nothing to the chain.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Gatekeeper, MCP_TOOLS, WHY, mcp } from './lib/gate.mjs';
import { Chain } from './lib/chain.mjs';

const { Gate: G } = globalThis, DAY = 86_400_000, TRIAL = 30, KEEP_AFTER = 7, KEEP = 1000;
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const sha = t => createHash('sha256').update(t).digest('hex'), same = (a, b) => timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-max-age': '86400' };

class Box {   // One folder per trial. Same shape as the app's own store.
  constructor(dir) { this.dir = dir; }
  read(name, fallback) { let raw; try { raw = fs.readFileSync(path.join(this.dir, name), 'utf8'); } catch { return fallback; } return JSON.parse(raw); }
  write(name, value) { const to = path.join(this.dir, name), tmp = to + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 }); fs.renameSync(tmp, to); return value; }
}
class Meter {   // Counts in memory only. Addresses are not written down.
  constructor(max, ms) { this.max = max; this.ms = ms; this.map = new Map(); }
  hit(k) { const now = Date.now(); let e = this.map.get(k); if (!e || now > e.end) { if (this.map.size > 20_000) this.sweep(); if (this.map.size > 20_000) return false; this.map.set(k, e = { n: 0, end: now + this.ms }); } return ++e.n <= this.max; }
  sweep() { const now = Date.now(); for (const [k, e] of this.map) if (now > e.end) this.map.delete(k); }
}

export function createApi({ dir, chain = new Chain(), trustProxy = false, limits = {} }) {
  const L = { ip: 90, account: 60, trials: 3, day: 300, accounts: 3000, ...limits }, home = path.join(dir, 'trials'); fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const perIp = new Meter(L.ip, 60_000), perAccount = new Meter(L.account, 60_000), trials = new Meter(L.trials, DAY), all = new Meter(L.day, DAY), open = new Map();
  const load = id => {
    let a = open.get(id);
    if (!a) { const box = new Box(path.join(home, id)), info = box.read('account.json', null); if (!info) return null; a = { info, gate: new Gatekeeper(box, chain, { keep: KEEP }), active: 0 }; }
    open.delete(id); open.set(id, a);
    if (open.size > 200) for (const [k, x] of open) if (!x.active && k !== id) { open.delete(k); break; }
    return a;
  };
  const drop = id => { open.delete(id); fs.rmSync(path.join(home, id), { recursive: true, force: true }); };
  const sweep = () => { for (const m of [perIp, perAccount, trials, all]) m.sweep(); for (const id of fs.readdirSync(home)) if (/^[0-9a-f]{16}$/.test(id)) { const a = load(id); if (a && !a.active && Date.now() > a.info.until + KEEP_AFTER * DAY) drop(id); } };
  const clock = setInterval(sweep, 3_600_000); clock.unref();

  function who(req) {
    const m = /^Bearer cs_(agent|owner)_([0-9a-f]{16})_([0-9a-f]{48})$/.exec(req.headers.authorization || ''); if (!m) throw fail(401, 'no_key', 'Send your key as "Authorization: Bearer cs_...".');
    const a = load(m[2]); if (!a || !same(a.info[m[1]], sha(m[3]))) throw fail(401, 'bad_key', 'This key is not valid.');
    if (!perAccount.hit(m[2])) throw fail(429, 'slow_down', 'Too many calls. Wait a minute.');
    return { ...a, box: a, id: m[2], role: m[1], over: Date.now() > a.info.until };
  }
  const only = (me, role, ended) => { if (me.role !== role) throw fail(403, 'wrong_key', role === 'owner' ? 'Only the owner key can do this. An agent can never approve or change rules.' : 'Use the agent key for this.'); if (me.over && !ended) throw fail(403, 'trial_ended', 'The 30-day trial has ended. Receipts can still be downloaded for 7 days. The gate in the free app has no time limit.'); return me; };
  const plain = r => ({ ...r, reasons: (r.why || []).map(c => WHY[c] || c) });
  const account = me => ({ role: me.role, started: me.info.at, until: me.info.until, ended: me.over });

  async function start(ip) {
    if (!trials.hit(ip)) throw fail(429, 'slow_down', 'Too many trials from this address today.');
    if (fs.readdirSync(home).length >= L.accounts || !all.hit('all')) throw fail(503, 'full', 'No free places right now. Try again tomorrow, or use the gate in the free app.');
    const id = randomBytes(8).toString('hex'), agent = randomBytes(24).toString('hex'), owner = randomBytes(24).toString('hex'), at = Date.now(), until = at + TRIAL * DAY;
    fs.mkdirSync(path.join(home, id), { mode: 0o700 }); new Box(path.join(home, id)).write('account.json', { at, until, agent: sha(agent), owner: sha(owner) });
    return { agent_key: `cs_agent_${id}_${agent}`, owner_key: `cs_owner_${id}_${owner}`, until, note: 'Save both keys now. They are not shown again.' };
  }
  function rulesFrom(r) {   // For the open check: rules come with the call and are forgotten after it.
    const list = v => Array.isArray(v) ? v.slice(0, 200) : [], n = v => { if (!/^\d{1,78}$/.test(String(v))) throw fail(400, 'bad_rules', 'Limits are whole numbers in the smallest unit, as text.'); return String(v); }, a = v => { const x = G.address(v); if (!x) throw fail(400, 'bad_rules', 'A rule has an address that is not valid.'); return x; };
    return { tokens: list(r?.tokens).map(t => ({ address: a(t?.address), max: n(t.max), day: n(t.day ?? t.max), auto: n(t.auto ?? '0') })), people: list(r?.receivers).map(p => ({ address: a(p) })), approve: r?.approvals === true };
  }
  function check(b) { const rules = rulesFrom(b.rules); let info; try { info = G.decode(b.transaction); } catch (e) { if (!WHY[e.code]) throw e; return plain({ verdict: 'deny', why: [e.code] }); } return plain({ info, ...G.judge(info, rules) }); }

  const ID = '([0-9a-f-]{36})', AD = '(0x[0-9a-fA-F]{40})';
  const routes = [
    ['GET', '/status', async () => ({ ok: true, chain_id: G.CHAIN, trial_days: TRIAL, holds_wallet_keys: false, sends_transactions: false, tools: MCP_TOOLS.map(t => t.name) })],
    ['POST', '/trial', async c => start(c.ip)],
    ['POST', '/check', async c => check(c.body)],
    ['POST', '/verify', async c => { const f = c.body; if (f?.format !== 'cypherstead-receipts-1' || !Array.isArray(f.receipts) || f.receipts.length > 5000 || !f.end) throw fail(400, 'bad_file', 'This is not a Cypherstead receipt file.'); return { ...await G.verify(f.receipts, f.key, f.end), key: f.key }; }],
    ['GET', '/account', async c => account(c.me()), ],
    ['DELETE', '/account', async c => { const me = only(c.me(), 'owner', true); drop(me.id); return { deleted: true }; }],
    ['POST', '/gate/check', async c => { const me = c.me(); if (me.over) only(me, me.role); return plain(await me.gate.check(c.body.transaction)); }],
    ['GET', '/gate', async c => { const me = only(c.me(), 'owner', true); return { ...await me.gate.view(), account: account(me) }; }],
    ['POST', '/gate/tokens', async c => { await only(c.me(), 'owner').gate.addToken(c.body); return { saved: true }; }],
    ['DELETE', '/gate/tokens/' + AD, async c => { await only(c.me(), 'owner').gate.drop('tokens', c.args[0].toLowerCase()); return { removed: true }; }],
    ['POST', '/gate/receivers', async c => { await only(c.me(), 'owner').gate.addPerson(c.body); return { saved: true }; }],
    ['DELETE', '/gate/receivers/' + AD, async c => { await only(c.me(), 'owner').gate.drop('people', c.args[0].toLowerCase()); return { removed: true }; }],
    ['POST', '/gate/approvals', async c => { await only(c.me(), 'owner').gate.approvals(c.body.on); return { on: c.body.on === true }; }],
    ['POST', '/requests', async c => plain(await only(c.me(), 'agent').gate.request(c.body.transaction, c.body.request_key))],
    ['GET', '/requests/' + ID, async c => { const me = c.me(); if (me.over) only(me, me.role); return plain(await me.gate.status(c.args[0])); }],
    ['POST', '/requests/' + ID + '/use', async c => plain(await only(c.me(), 'agent').gate.spend(c.args[0], c.body.transaction))],
    ['POST', '/requests/' + ID + '/decision', async c => { const me = only(c.me(), 'owner'); if (typeof c.body.allow !== 'boolean') throw fail(400, 'bad_input', 'Send { "allow": true } or { "allow": false }.'); return plain(await me.gate.decide(c.args[0], c.body.allow)); }],
    ['GET', '/receipts', async c => only(c.me(), 'owner', true).gate.export()],
  ].map(([m, p, run]) => ({ m, re: new RegExp(`^/api/v1${p}$`), run }));

  async function read(req, max) {
    if (+req.headers['content-length'] > max) throw fail(413, 'too_big', 'That is too large.');
    let size = 0; const parts = []; for await (const x of req) { size += x.length; if (size > max) throw fail(413, 'too_big', 'That is too large.'); parts.push(x); }
    let o; try { o = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); } catch { throw fail(400, 'bad_json', 'Send valid JSON.'); } if (!o || typeof o !== 'object') throw fail(400, 'bad_json', 'Send a JSON object.'); return o;
  }
  // Returns false when the path is not ours, so a local site server can go on.
  async function handle(req, res) {
    const url = new URL(req.url, 'http://x').pathname; if (url !== '/mcp' && !url.startsWith('/api/')) return false;
    const json = (status, o) => { if (!res.headersSent) res.writeHead(status, HEAD); res.end(o === undefined ? '' : JSON.stringify(o)); };
    let held; try {
      if (req.method === 'OPTIONS') { json(204); return true; }
      const seen = (trustProxy && String(req.headers['x-real-ip'] || '')) || req.socket.remoteAddress || '', ip = seen.includes(':') && !seen.startsWith('::ffff:') ? seen.split(':').slice(0, 4).join(':') : seen; if (!perIp.hit(ip)) throw fail(429, 'slow_down', 'Too many calls. Wait a minute.');
      const me = () => { const x = who(req); held = x.box; held.active++; return x; };
      if (url === '/mcp') { if (req.method !== 'POST') throw fail(405, 'method', 'Use POST.'); const m = only(me(), 'agent'), out = await mcp(m.gate, await read(req, 100_000)); json(out ? 200 : 202, out ?? undefined); return true; }
      const hits = routes.filter(r => r.re.test(url)); if (!hits.length) throw fail(404, 'not_found', 'There is nothing here. See /hosted.html.');
      const r = hits.find(x => x.m === req.method); if (!r) throw fail(405, 'method', 'This path does not take that method.');
      const body = req.method === 'POST' ? await read(req, url.endsWith('/verify') ? 2_000_000 : 100_000) : {};
      json(200, await r.run({ body, ip, me, args: url.match(r.re).slice(1) }));
    } catch (e) { if (!e.status) console.error(e); json(e.status || 500, { error: e.code || (e.status === 409 ? 'conflict' : e.status === 404 ? 'not_found' : e.status ? 'bad_input' : 'server'), message: e.status ? e.message : 'Something went wrong on our side.' }); }
    finally { if (held) held.active--; req.resume(); }
    return true;
  }
  return { handle, sweep, stop: () => clearInterval(clock), load };
}
