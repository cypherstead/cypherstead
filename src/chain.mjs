// Robinhood Chain mainnet, read only. There is no wallet, no key and no way to send anything from here.
export const RH = { id: 4663, name: 'Robinhood Chain', rpc: 'https://rpc.mainnet.chain.robinhood.com' };
const fail = m => Object.assign(new Error(m), { status: 400 });
const hexText = h => {   // ABI string, or the old bytes32 form. A token picks its own name, so it is cut short and stripped.
  const b = Buffer.from(String(h ?? '').slice(2), 'hex'); if (b.length < 32) return '';
  const long = b.length >= 64 && b.readUInt32BE(28) === 32, n = long ? Math.min(b.readUInt32BE(60), b.length - 64) : 32;
  return b.subarray(long ? 64 : 0, long ? 64 + n : 32).toString('utf8').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, 60);
};
export const units = (v, d, show = 6) => { const s = BigInt(v).toString().padStart(d + 1, '0'), cut = s.length - d, f = s.slice(cut).slice(0, show).replace(/0+$/, ''); return s.slice(0, cut).replace(/\B(?=(\d{3})+$)/g, ',') + (f && '.' + f); };

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', ZERO = '0x' + '0'.repeat(40), DEAD = '0x' + '0'.repeat(36) + 'dead';
const POOLS = '0x8366a39cc670b4001a1121b8f6a443a643e40951';   // Uniswap v4 keeps the tokens of all its pools in this one contract.
const SPAN = 1e7, MAX_LOGS = 40_000;   // The public node reads 10 million blocks and 10,000 transfers at a time.
const hex = n => '0x' + n.toString(16), wide = a => a.slice(2).toLowerCase().padStart(64, '0'), short = t => '0x' + t.slice(-40).toLowerCase(), word = r => /^0x[0-9a-f]{64}$/i.test(r?.result ?? '') ? BigInt(r.result) : null;
const rest = ms => new Promise(r => setTimeout(r, ms));
const share = (n, all) => all > 0n ? Number(n * 1_000_000n / all) / 10_000 : 0;

export class Chain {
  constructor({ rpc = RH.rpc } = {}) { this.rpc = rpc; this.sure = false; }
  async ask(calls) {
    // The public node turns away big bundles, so they go out 20 at a time.
    if (calls.length > 20) { const out = []; for (let i = 0; i < calls.length; i += 20) out.push(...await this.ask(calls.slice(i, i + 20))); return out; }
    let r, list; const body = JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params })));
    try {
      // The public node allows only so many questions at once. When it says so, wait and ask again, at most three times.
      // A browser cannot see that answer and only reports a failed request, so that is tried again too.
      for (let wait = 1500; ; wait *= 2) { r = null; try { r = await fetch(this.rpc, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(12_000) }); } catch (e) { if (e.name !== 'TypeError' || wait > 6000 || typeof document === 'undefined') throw e; } if (r && (r.status !== 429 || wait > 6000)) break; await rest(wait); }
      if (r.status === 429) throw 429; list = await r.json();
    } catch (e) { if (e === 429) throw fail('Robinhood Chain is busy right now. Try again in a minute.'); throw fail('Robinhood Chain is not answering. It may be busy, or your internet is off. Try again in a minute.'); }
    if (!Array.isArray(list)) throw fail('Robinhood Chain gave an answer Cypherstead does not understand.');
    return calls.map((c, i) => list.find(x => x.id === i) || { error: { message: 'no answer' } });
  }
  // A dry run on the node: nothing is signed or sent. 'works', 'fails' or 'offline'.
  async rehearse({ from, to, data }) {
    try {
      const [id, r] = await this.ask([['eth_chainId', []], ['eth_call', [{ from, to, data }, 'latest']]]); if (parseInt(id.result) !== RH.id) return 'offline';
      if (r.error) return r.error.code === 3 || /revert/i.test(r.error.message || '') ? 'fails' : 'offline';
      return /^0x0{64}$/.test(r.result) ? 'fails' : 'works';
    } catch { return 'offline'; }
  }
  need(r) { if (!r || r.error) throw fail('Robinhood Chain could not answer that. Try again.'); return r.result; }
  // Who holds a token. Counted from its public transfers, then every balance shown is read again from the token itself.
  async holders(query) {
    const t = await this.look(query); if (t.kind !== 'token') throw fail('That address is not a standard token.');
    const token = t.address.toLowerCase(), read = data => ['eth_call', [{ to: token, data }, 'latest']], [h, s] = await this.ask([['eth_blockNumber', []], read('0x18160ddd')]);
    const head = parseInt(this.need(h)), supply = BigInt(this.need(s)); if (!supply) throw fail('This token has no supply yet.');
    // Newest first. A quiet token is read in big steps; a busy one gets smaller steps until enough has been seen.
    const logs = [], stop = Date.now() + 14_000; let end = head, span = SPAN;
    while (end >= 0 && logs.length < MAX_LOGS && Date.now() < stop) {
      const parts = []; for (let b = end; b >= 0 && parts.length < (span === SPAN ? 4 : 1); b -= span) parts.push([Math.max(0, b - span + 1), b]); if (end !== head) await rest(250);
      const got = await this.ask(parts.map(([a, b]) => ['eth_getLogs', [{ address: token, topics: [TRANSFER], fromBlock: hex(a), toBlock: hex(b) }]])); let ok = 0;
      for (const r of got) { if (r.error) break; logs.push(...r.result); end = parts[ok++][0] - 1; }
      if (ok < got.length) { if (span < 10 || !/limit|exceed|too (many|large)|size/i.test(got[ok].error.message || '')) this.need(got[ok]); span = Math.floor(span / 10); } else if (span < SPAN && got[0].result.length < 2500) span = Math.min(SPAN, span * 3);
    }
    const whole = end < 0, sum = new Map(); let first = null;
    for (const l of logs) {
      if (l.topics.length !== 3) continue; const v = BigInt(l.data), from = short(l.topics[1]), to = short(l.topics[2]);
      sum.set(from, (sum.get(from) || 0n) - v); sum.set(to, (sum.get(to) || 0n) + v); if (!first || parseInt(l.blockNumber) < parseInt(first.blockNumber)) first = l;
    }
    sum.delete(ZERO); const held = [...sum].filter(([a, v]) => a !== DEAD && (!whole || v > 0n)).sort((a, b) => a[1] < b[1] ? 1 : -1), picks = [ZERO, DEAD, ...held.slice(0, whole ? 30 : 80).map(x => x[0])], got = [];
    got.push(...await this.ask(picks.map(a => read('0x70a08231' + wide(a)))));
    const live = picks.map((a, i) => ({ address: a, n: word(got[i]) || 0n })).filter(x => x.n > 0n), burned = live.filter(x => x.address === ZERO || x.address === DEAD).reduce((n, x) => n + x.n, 0n);
    const top = live.filter(x => x.address !== ZERO && x.address !== DEAD).sort((a, b) => a.n < b.n ? 1 : -1).slice(0, 20), facts = top.length ? await this.ask(top.flatMap(x => [['eth_getCode', [x.address, 'latest']], ['eth_call', [{ to: x.address, data: '0x0dfe1681' }, 'latest']]])) : [];
    const [tx, block] = whole && first ? await this.ask([['eth_getTransactionByHash', [first.transactionHash]], ['eth_getBlockByNumber', [first.blockNumber, false]]]) : [], maker = tx?.result?.from?.toLowerCase() || '';
    const kind = (x, i) => { const code = facts[i * 2]?.result || '0x'; return x.address === POOLS || (code !== '0x' && word(facts[i * 2 + 1])) ? 'pool' : code === '0x' || code.startsWith('0xef0100') ? 'wallet' : 'contract'; };
    return { ...t, whole, holders: whole ? held.length : null, transfers: logs.length, burned: share(burned, supply), maker, since: block?.result ? parseInt(block.result.timestamp) * 1000 : null, top: top.map((x, i) => ({ address: x.address, kind: kind(x, i), maker: x.address === maker, share: share(x.n, supply), amount: units(x.n, t.decimals, 2) })) };
  }
  // Tokens whose whole supply was made in about the last half hour. That is how most launches look.
  async fresh() {
    if (this.latest && Date.now() - this.latest.at < 60_000) return this.latest.list;
    const [id, h] = await this.ask([['eth_chainId', []], ['eth_blockNumber', []]]); if (parseInt(this.need(id)) !== RH.id) throw fail('That server is not Robinhood Chain.');
    const head = parseInt(this.need(h)), seen = new Map(), parts = [[Math.max(0, head - 13_999), head]], [now, old, ...found] = await this.ask([...[head, Math.max(0, head - 14_000)].map(b => ['eth_getBlockByNumber', [hex(b), false]]), ...parts.map(([a, b]) => ['eth_getLogs', [{ topics: [TRANSFER, '0x' + '0'.repeat(64)], fromBlock: hex(a), toBlock: hex(b) }]])]);
    for (const r of found) for (const l of r.result || []) if (l.topics.length === 3 && l.data.length === 66) { const x = seen.get(l.address) || { n: 0, block: parseInt(l.blockNumber), made: 0n }; x.n++; x.made += BigInt(l.data); seen.set(l.address, x); }
    const t1 = parseInt(this.need(now).timestamp), pace = (t1 - parseInt(this.need(old).timestamp)) / 14_000, all = [...seen].filter(([, x]) => x.n === 1).sort((a, b) => b[1].block - a[1].block).slice(0, 15), list = []; await rest(400);
    const r = all.length ? await this.ask(all.flatMap(([to]) => ['0x18160ddd', '0x06fdde03', '0x95d89b41', '0x313ce567'].map(data => ['eth_call', [{ to, data }, 'latest']]))) : [];
    all.forEach(([address, x], j) => { const [s, n, y, d] = r.slice(j * 4, j * 4 + 4), symbol = y.error ? '' : hexText(y.result), dec = word(d); if (word(s) === x.made && x.made > 0n && symbol && dec !== null && dec <= 36n && list.length < 12) list.push({ address, name: n.error ? '' : hexText(n.result), symbol, supply: units(x.made, Number(dec), 0), at: Math.round((t1 - (head - x.block) * pace) * 1000) }); });
    this.latest = { at: Date.now(), list }; return list;
  }
  async look(query) {
    const q = String(query ?? '').trim(), tx = /^0x[0-9a-f]{64}$/i.test(q);
    if (!tx && !/^0x[0-9a-f]{40}$/i.test(q)) throw fail('Give a full address (0x and 40 characters) or a transaction (0x and 64 characters).');
    const need = r => { if (r.error) throw fail('Robinhood Chain could not answer that. Try again.'); return r.result; };
    if (!this.sure) { if (parseInt(need((await this.ask([['eth_chainId', []]]))[0])) !== RH.id) throw fail('That server is not Robinhood Chain.'); this.sure = true; }
    if (tx) {
      const [a, b] = (await this.ask([['eth_getTransactionByHash', [q]], ['eth_getTransactionReceipt', [q]]])).map(need);
      if (!a) return { kind: 'missing', hash: q };
      return { kind: 'tx', hash: q, state: !b ? 'waiting' : BigInt(b.status) ? 'done' : 'failed', from: a.from, to: a.to, eth: units(a.value, 18), fee: b ? units(BigInt(b.gasUsed) * BigInt(b.effectiveGasPrice), 18, 9) : '' };
    }
    const call = data => ['eth_call', [{ to: q, data }, 'latest']];
    const [bal, count, code, name, symbol, dec, supply] = await this.ask([['eth_getBalance', [q, 'latest']], ['eth_getTransactionCount', [q, 'latest']], ['eth_getCode', [q, 'latest']], call('0x06fdde03'), call('0x95d89b41'), call('0x313ce567'), call('0x18160ddd')]);
    const out = { kind: need(code) === '0x' ? 'wallet' : 'contract', address: q, eth: units(need(bal), 18), sent: parseInt(need(count)) };
    const d = word(dec), s = word(supply), sym = symbol.error ? '' : hexText(symbol.result);
    if (out.kind === 'contract' && d !== null && d <= 36n && s !== null && sym) return { ...out, kind: 'token', name: name.error ? '' : hexText(name.result), symbol: sym, decimals: Number(d), supply: units(s, Number(d), 2) };
    return out;
  }
}
export function chainText(r) {
  if (r.kind === 'missing') return 'No such transaction on Robinhood Chain.';
  if (r.kind === 'tx') return `Transaction on Robinhood Chain: ${r.state}. From ${r.from} to ${r.to || 'a new contract'}, ${r.eth} ETH.${r.fee ? ` Fee ${r.fee} ETH.` : ''}`;
  const base = `${r.address} on Robinhood Chain holds ${r.eth} ETH.`;
  return r.kind === 'token' ? `Token. It calls itself "${r.name}" (${r.symbol}). Supply ${r.supply}. ${base} Anyone can pick any name, so this does not show that the token is real or safe.` : r.kind === 'contract' ? `Contract, not a standard token. ${base}` : `Wallet. ${base} It has sent ${r.sent} transactions.`;
}
export function holdersText(r) {
  const pct = n => (n < 0.01 && n > 0 ? 'under 0.01' : +n.toFixed(2)) + '%', NAME = { pool: 'trading pool', contract: 'contract', wallet: 'wallet' }, wallets = r.top.filter(x => x.kind === 'wallet').slice(0, 10).reduce((n, x) => n + x.share, 0);
  return `Token "${r.name}" (${r.symbol}), supply ${r.supply}. ${r.whole ? `${r.holders} holders.` : 'Too busy to count every holder, so only recent traders were checked and larger holders may be missing.'} The ten largest wallets seen hold ${pct(wallets)}. Burned: ${pct(r.burned)}.${r.since ? ` First transfer: ${new Date(r.since).toISOString().slice(0, 16).replace('T', ' ')} UTC.` : ''}\nLargest:\n${r.top.slice(0, 10).map(x => `${x.address} ${NAME[x.kind]}${x.maker ? ', launched it' : ''}: ${pct(x.share)}`).join('\n')}\nOne person can own many wallets. This does not show that the token is safe, and it is not advice to buy or sell.`;
}
export const freshText = list => list.length ? `Tokens made in about the last half hour on Robinhood Chain, newest first:\n${list.slice(0, 12).map(x => `"${x.name}" (${x.symbol}) ${x.address}`).join('\n')}\nNobody has checked them. Anyone can pick any name.` : 'No new tokens found in about the last half hour.';
