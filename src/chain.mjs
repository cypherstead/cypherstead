// Robinhood Chain mainnet, read only. There is no wallet, no key and no way to send anything from here.
export const RH = { id: 4663, name: 'Robinhood Chain', rpc: 'https://rpc.mainnet.chain.robinhood.com' };
const fail = m => Object.assign(new Error(m), { status: 400 });
const hexText = h => {   // ABI string, or the old bytes32 form. A token picks its own name, so it is cut short and stripped.
  const b = Buffer.from(String(h ?? '').slice(2), 'hex'); if (b.length < 32) return '';
  const long = b.length >= 64 && b.readUInt32BE(28) === 32, n = long ? Math.min(b.readUInt32BE(60), b.length - 64) : 32;
  return b.subarray(long ? 64 : 0, long ? 64 + n : 32).toString('utf8').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, 60);
};
export const units = (v, d, show = 6) => { const s = BigInt(v).toString().padStart(d + 1, '0'), cut = s.length - d, f = s.slice(cut).slice(0, show).replace(/0+$/, ''); return s.slice(0, cut).replace(/\B(?=(\d{3})+$)/g, ',') + (f && '.' + f); };

export class Chain {
  constructor({ rpc = RH.rpc } = {}) { this.rpc = rpc; this.sure = false; }
  async ask(calls) {
    let r, list; const body = JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params })));
    try { r = await fetch(this.rpc, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(12_000) }); list = await r.json(); } catch { throw fail('Robinhood Chain is not answering. Check your internet connection.'); }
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
    const word = r => /^0x[0-9a-f]{64}$/i.test(r.result ?? '') ? BigInt(r.result) : null, d = word(dec), s = word(supply), sym = symbol.error ? '' : hexText(symbol.result);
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
