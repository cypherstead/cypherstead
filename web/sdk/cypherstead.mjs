// Cypherstead gate SDK. One file, no dependencies. Node 18+, Deno, Bun and browsers. MIT license.
// Works with the hosted gate. The agent key asks; only the owner key can approve.
export class GateError extends Error { constructor(status, code, message) { super(message); this.name = 'GateError'; this.status = status; this.code = code; } }
class Base {
  #key;
  constructor({ key, url = 'https://cypherstead.xyz', timeout = 15_000, fetch: f = globalThis.fetch } = {}) { if (!key) throw new Error('Give a key.'); this.#key = key; this.url = url.replace(/\/+$/, ''); this.timeout = timeout; this.fetch = f; }
  async call(method, path, body) {
    const f = this.fetch, r = await f(this.url + '/api/v1' + path, { method, redirect: 'error', headers: { authorization: 'Bearer ' + this.#key, ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(this.timeout) });
    let o; try { o = await r.json(); } catch { throw new GateError(r.status, 'bad_answer', 'The gate gave an answer that is not JSON.'); }
    if (!r.ok) throw new GateError(r.status, o.error, o.message); return o;
  }
  account() { return this.call('GET', '/account'); }
  status(id) { return this.call('GET', '/requests/' + encodeURIComponent(id)); }
  check(transaction) { return this.call('POST', '/gate/check', { transaction }); }
}
export class GateAgent extends Base {
  /** Ask the gate. requestKey is your own unique name for this payment, so a repeated call counts once. */
  request(transaction, requestKey) { return this.call('POST', '/requests', { transaction, request_key: requestKey }); }
  /** Wait for the owner. Resolves when the request is no longer waiting. */
  async wait(id, { every = 3000, signal } = {}) { for (;;) { signal?.throwIfAborted(); const r = await this.status(id); if (r.state !== 'waiting') return r; await new Promise(ok => setTimeout(ok, every)); } }
  /** Use up a yes, right before you sign. Works once, for the same transaction only. */
  use(id, transaction) { return this.call('POST', `/requests/${encodeURIComponent(id)}/use`, { transaction }); }
  /** request, wait and use in one go. Calls sign(transaction) only after a yes. */
  async guard(transaction, requestKey, sign, options) { let r = await this.request(transaction, requestKey); if (r.state === 'waiting') r = await this.wait(r.id, options); if (r.state !== 'allowed') throw new GateError(403, r.state, `The gate said ${r.state}. ${(r.reasons || []).join(' ')}`.trim()); await this.use(r.id, transaction); return sign(transaction); }
}
export class GateOwner extends Base {
  gate() { return this.call('GET', '/gate'); }
  addToken({ address, max, day, auto }) { return this.call('POST', '/gate/tokens', { address, max: String(max), day: String(day), auto: String(auto ?? 0) }); }
  removeToken(address) { return this.call('DELETE', '/gate/tokens/' + address); }
  addReceiver({ address, name }) { return this.call('POST', '/gate/receivers', { address, name }); }
  removeReceiver(address) { return this.call('DELETE', '/gate/receivers/' + address); }
  approvals(on) { return this.call('POST', '/gate/approvals', { on }); }
  decide(id, allow) { return this.call('POST', `/requests/${encodeURIComponent(id)}/decision`, { allow }); }
  receipts() { return this.call('GET', '/receipts'); }
}
