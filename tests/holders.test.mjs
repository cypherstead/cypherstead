// Token holders and new tokens, against a pretend node with the same limits as the real one. No internet.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Chain, holdersText, freshText } from '../src/chain.mjs';
import { available } from '../src/tools.mjs';

const pad = v => BigInt(v).toString(16).padStart(64, '0'), word = v => '0x' + pad(v), who = n => '0x' + n.repeat(40), topic = a => '0x' + a.slice(2).padStart(64, '0');
const str = s => { const b = Buffer.from(s); return word(32) + pad(b.length) + b.toString('hex').padEnd(64, '0'); };
const TR = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', ZERO = who('0'), DEAD = '0x' + '0'.repeat(36) + 'dead', T = who('2'), POOL = who('a'), LOCK = who('b'), ANN = who('c'), BEN = who('d'), HEAD = 25_000_000;
const moves = [[ZERO, ANN, 1000, 24_990_000], [ANN, POOL, 600, 24_990_001], [ANN, LOCK, 100, 24_990_002], [POOL, BEN, 50, 24_999_000], [ANN, DEAD, 25, 24_999_500]];
const bal = {}; for (const [f, t, n] of moves) { bal[f] = (bal[f] || 0) - n; bal[t] = (bal[t] || 0) + n; }
let node, url, crowded = false, limit = 0, methods = new Set();
before(async () => {
  node = http.createServer(async (req, res) => {
    let s = ''; for await (const c of req) s += c; if (limit > 0) { limit--; res.writeHead(429); return res.end('{"error":{"code":429}}'); }
    res.end(JSON.stringify(JSON.parse(s).map(({ id, method: m, params: [p, q] }) => {
      methods.add(m); const ok = result => ({ id, result }), no = message => ({ id, error: { message } });
      if (m === 'eth_chainId') return ok('0x1237'); if (m === 'eth_blockNumber') return ok('0x' + HEAD.toString(16)); if (m === 'eth_getBalance' || m === 'eth_getTransactionCount') return ok('0x0');
      if (m === 'eth_getCode') return ok([T, POOL, LOCK].includes(p) ? '0x60' : p === BEN ? '0xef0100' + 'e'.repeat(40) : '0x'); if (m === 'eth_getTransactionByHash') return ok({ from: ANN }); if (m === 'eth_getBlockByNumber') return ok({ timestamp: '0x' + (1_800_000_000 - Math.round((HEAD - parseInt(p)) / 8)).toString(16) });
      if (m === 'eth_call') { if (p.data.startsWith('0x70a08231')) return ok(word(Math.max(0, bal['0x' + p.data.slice(-40)] || 0))); if (p.data === '0x0dfe1681') return p.to === POOL ? ok(topic(T)) : no('reverted'); return p.to === T ? ok({ '0x06fdde03': str('Acme'), '0x95d89b41': str('ACME'), '0x313ce567': word(0), '0x18160ddd': word(1000) }[p.data]) : no('reverted'); }
      if (m === 'eth_getLogs') { const a = parseInt(p.fromBlock), b = parseInt(p.toBlock); if (b - a >= 1e7) return no('only 10000000 are allowed'); if (crowded && b - a > 2000) return no('logs matched by query exceeds limit of 10000'); return ok(moves.filter(([f, , , n]) => n >= a && n <= b && (!p.topics[1] || f === ZERO)).map(([f, t, n, at]) => ({ address: T, topics: [TR, topic(f), topic(t)], data: word(n), blockNumber: '0x' + at.toString(16), transactionHash: '0x' + 'f'.repeat(64) }))); } return no('unknown');
    }).reverse()));
  });
  await new Promise(r => node.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${node.address().port}`;
});
after(() => node.close());

test('holders are counted, sorted into kinds and add up to the supply', async () => {
  const r = await new Chain({ rpc: url }).holders(T); assert.equal(r.whole, true); assert.equal(r.holders, 4); assert.equal(r.burned, 2.5); assert.equal(r.maker, ANN);
  assert.deepEqual(r.top.map(x => [x.address, x.kind, x.share]), [[POOL, 'pool', 55], [ANN, 'wallet', 27.5], [LOCK, 'contract', 10], [BEN, 'wallet', 5]]); assert.equal(r.top.reduce((n, x) => n + x.share, r.burned), 100);
  assert.match(holdersText(r), /ten largest wallets seen hold 32\.5%/); assert.match(holdersText(r), /does not show that the token is safe/);
});
test('new tokens are found by their first transfer', async () => {
  const l = await new Chain({ rpc: url }).fresh(); assert.deepEqual(l.map(x => [x.address, x.symbol, x.supply]), [[T, 'ACME', '1,000']]); assert.ok(Math.abs(l[0].at / 1000 - (1_800_000_000 - 1250)) < 2); assert.match(freshText(l), /Nobody has checked them/); assert.match(freshText([]), /No new tokens/);
});
test('when the node says slow down, it waits and tries again', async () => { limit = 1; assert.equal((await new Chain({ rpc: url }).look(T)).symbol, 'ACME'); });
test('a wallet has no holders, and a busy token says that it was not counted fully', async () => {
  const c = new Chain({ rpc: url }); await assert.rejects(c.holders(ANN), /not a standard token/); crowded = true; const now = Date.now; let t = now(); Date.now = () => t += 4000; try { const r = await c.holders(T); assert.equal(r.whole, false); assert.equal(r.holders, null); assert.match(holdersText(r), /Too busy to count/); } finally { Date.now = now; crowded = false; }
});
test('it only reads, and it stays off until chain is turned on', () => { assert.ok([...methods].every(m => /^eth_(chainId|call|blockNumber|get)/.test(m))); const names = t => available({ tools: t, folder: '' }).map(x => x.function.name); assert.ok(!names({}).includes('token_holders')); assert.ok(names({ chain: true }).includes('token_holders') && names({ chain: true }).includes('new_tokens')); });
