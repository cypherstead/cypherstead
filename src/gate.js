// The gate: reads the raw bytes of a token transaction, holds them against the owner's rules, and signs what was decided.
// Plain functions, no network and no wallet. The same file runs in the app and on the website.
globalThis.Gate = (() => {
  const CHAIN = 4663, TRANSFER = 'a9059cbb', APPROVE = '095ea7b3', NONE = '0x' + '0'.repeat(40), ENDLESS = 1n << 255n;
  const address = v => /^0x[0-9a-f]{40}$/i.test(v ?? '') ? v.toLowerCase() : '';
  const bad = code => Object.assign(new Error(code), { code });
  const pad = v => BigInt(v).toString(16).padStart(64, '0');
  const encode = (action, who, amount) => '0x' + (action === 'approve' ? APPROVE : TRANSFER) + pad(who) + pad(amount);
  const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), raw = h => Uint8Array.from(String(h).match(/../g) || [], x => parseInt(x, 16));
  const canon = o => Array.isArray(o) ? `[${o.map(canon)}]` : o && typeof o === 'object' ? `{${Object.keys(o).sort().filter(k => o[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(o[k]))}}` : JSON.stringify(o ?? null);
  const hash = async o => hex(await crypto.subtle.digest('SHA-256', enc.encode(canon(o))));

  // Only two shapes get through: transfer and approve, exactly 68 bytes, with no ETH attached.
  function decode(tx) {
    const from = address(tx?.from), to = address(tx?.to), data = String(tx?.data ?? '').toLowerCase(), chain = Number(tx?.chainId), v = String(tx?.value ?? '0').trim();
    if (chain !== CHAIN) throw bad('chain'); if (!from || !to) throw bad('address');
    if (!/^(0x[0-9a-f]{1,64}|\d{1,78})$/i.test(v) || BigInt(v) !== 0n) throw bad('value');
    if (!/^0x[0-9a-f]{136}$/.test(data)) throw bad('shape');
    const act = data.slice(2, 10); if (act !== TRANSFER && act !== APPROVE) throw bad('shape');
    if (/[^0]/.test(data.slice(10, 34))) throw bad('shape');   // Something hidden in front of the address.
    return { chainId: CHAIN, action: act === APPROVE ? 'approve' : 'transfer', token: to, from, who: '0x' + data.slice(34, 74), amount: BigInt('0x' + data.slice(74)).toString() };
  }
  const envelope = d => ({ chainId: d.chainId, from: d.from, to: d.token, value: '0', data: encode(d.action, d.who, d.amount) });

  // Same transaction and same rules give the same answer, every time. No model is asked.
  function judge(d, rules, used = '0') {
    const no = [], ask = [], n = BigInt(d.amount), t = rules.tokens.find(x => x.address === d.token);
    if (!t) no.push('token');
    if (d.who === NONE) no.push('nobody'); else if (d.who === d.token) no.push('self'); else if (!rules.people.some(p => p.address === d.who)) no.push('stranger');
    if (n === 0n && d.action === 'transfer') no.push('zero');
    if (d.action === 'approve' && n !== 0n) { if (n >= ENDLESS) no.push('endless'); else if (!rules.approve) no.push('approve'); else ask.push('allowance'); }
    if (t && n > BigInt(t.max)) no.push('max'); else if (t && n + BigInt(used) > BigInt(t.day)) no.push('day'); else if (t && n > BigInt(t.auto)) ask.push('auto');
    return no.length ? { verdict: 'deny', why: no } : ask.length ? { verdict: 'ask', why: ask } : { verdict: 'allow', why: [] };
  }

  const keys = () => crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const publicHex = async k => hex(await crypto.subtle.exportKey('raw', k));
  const sign = async (key, o) => hex(await crypto.subtle.sign('Ed25519', key, enc.encode(canon(o))));
  // A receipt carries the fingerprint of the one before it, so nothing can be changed, moved or taken out unseen.
  async function seal(key, last, body) { const b = { ...body, n: (last?.body.n || 0) + 1, prev: last?.hash || '' }; return { body: b, hash: await hash(b), sig: await sign(key, b) }; }
  const head = async (key, list, at) => { const h = { n: list.at(-1)?.body.n || 0, last: list.at(-1)?.hash || '', at }; return { ...h, sig: await sign(key, h) }; };
  async function verify(list, pub, end) {
    let key; try { key = await crypto.subtle.importKey('raw', raw(pub), { name: 'Ed25519' }, false, ['verify']); } catch { return { ok: false, why: 'key', at: 0 }; }
    const good = (sig, o) => /^[0-9a-f]{128}$/.test(sig) ? crypto.subtle.verify('Ed25519', key, raw(sig), enc.encode(canon(o))) : false;
    let last = null;
    for (const r of list) {
      const at = r?.body?.n ?? 0;
      if (!r?.body || await hash(r.body) !== r.hash) return { ok: false, why: 'changed', at };
      if (last ? r.body.prev !== last.hash || at !== last.body.n + 1 : at === 1 ? r.body.prev !== '' : !(at > 1)) return { ok: false, why: 'order', at };
      if (!await good(r.sig, r.body)) return { ok: false, why: 'signature', at }; last = r;
    }
    if (end) { const { sig, ...h } = end; if (!await good(sig, h) || h.n !== (last?.body.n || 0) || h.last !== (last?.hash || '')) return { ok: false, why: 'missing', at: last?.body.n || 0 }; }
    return { ok: true, count: list.length, from: list[0]?.body.n || 0 };
  }
  return { CHAIN, address, encode, decode, envelope, judge, hash, keys, publicHex, seal, head, verify };
})();
