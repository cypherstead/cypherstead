// Runs the app's own server code inside the page. Requests to /api never leave the browser.
import './seed.mjs';
import fs, { open, trouble } from './shim/fs.mjs';
import { Buffer } from './shim/buffer.mjs';
import { createServer } from 'app/server.mjs';
import { Store } from 'app/store.mjs';
import { Trade } from 'app/trade.mjs';
import { Chain } from 'app/chain.mjs';
import { Gatekeeper } from 'app/gate.mjs';
import { addFile, walk } from 'app/files.mjs';

const HOME = '/files/Cypherstead', SELF = '127.0.0.1:4321', net = globalThis.fetch.bind(globalThis);
if (!ReadableStream.prototype[Symbol.asyncIterator]) ReadableStream.prototype[Symbol.asyncIterator] = async function* () { const r = this.getReader(); try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } } finally { r.releaseLock(); } };
const local = h => h === 'localhost' || /^127\./.test(h), stop = (text, status) => { throw Object.assign(new Error(text), { status }); };
// A visitor is only asked for access to their own computer after they press the button for it.
const outside = (u, o = {}) => { const url = new URL(u, location.href); if (local(url.hostname) && url.origin !== location.origin && localStorage.ownModel !== '1') return Promise.reject(new TypeError('off')); if (url.hostname === 'api.anthropic.com') o = { ...o, headers: { ...o.headers, 'anthropic-dangerous-direct-browser-access': 'true' } }; return net(u, { ...o, credentials: url.origin === location.origin ? 'same-origin' : 'omit', referrerPolicy: 'no-referrer' }); };

class PracticeTrade extends Trade {
  connect() { stop('The online version only trades practice money. For a real exchange key, use the app on your PC.', 409); }
  setMode(m) { if (m !== 'paper') stop('The online version only trades practice money. Test network and real money are in the app on your PC.', 409); return super.setMode(m); }
}
class PageGate extends Gatekeeper { async connect() { stop('Other agents cannot reach a browser tab. Use the hosted gate instead.', 409); } }

let jar = '', server;
async function ask(u, o = {}) {
  const raw = o.body == null ? new Uint8Array() : new Uint8Array(await new Response(o.body).arrayBuffer());
  return new Promise((ok, bad) => {
    const ends = []; let feed, open = false; const body = new ReadableStream({ start(c) { feed = c; }, cancel() { ends.forEach(f => f()); } });
    const res = {
      headersSent: false, destroyed: false, writableEnded: false, on(e, f) { if (e === 'close') ends.push(f); }, setHeader(k, v) { if (k === 'set-cookie') jar = /Max-Age=0/.test(v) ? '' : v.split(';')[0]; },
      writeHead(status, headers) { this.headersSent = open = true; ok(new Response(status === 204 ? null : body, { status, headers })); return this; },
      write(t) { if (!this.destroyed) feed.enqueue(new TextEncoder().encode(t)); }, end(t) { if (this.writableEnded || this.destroyed) return; if (t) this.write(t); this.writableEnded = true; feed.close(); },
    };
    o.signal?.addEventListener('abort', () => { if (res.writableEnded) return; res.destroyed = true; ends.forEach(f => f()); const e = o.signal.reason; if (open) feed.error(e); else bad(e); }, { once: true });
    const req = { method: o.method || 'GET', url: u, headers: { host: SELF, cookie: jar, 'x-cypherstead': '1' }, async *[Symbol.asyncIterator]() { if (raw.length) yield Buffer.from(raw); } };
    server.run(req, res).catch(bad);
  });
}

globalThis.WEB = {
  // Files the agent works with. They are in this browser only, so they can be taken out again.
  open: p => fs.readFileSync(p.startsWith('/') ? p : `${HOME}/${p}`), remove: p => fs.rmSync(`${HOME}/${p}`),
  allowOwn() { localStorage.ownModel = '1'; }, get own() { return localStorage.ownModel === '1'; },
  accept: '.txt,.md,.csv,.tsv,.json,.html,.docx,.xlsx,.pptx,.log,.xml,.yml', home: HOME,
  list: () => walk(HOME).sort((a, b) => b.time - a.time), add: (name, b) => addFile(HOME, name, Buffer.from(b)),
  // "Saved notes/plan.docx. More words" -> notes/plan.docx, if it is really there.
  find(t) { const m = /^Saved (.+)/.exec(t); if (!m) return ''; const art = /^(.+?\.(?:glb|svg))\./i.exec(m[1])?.[1]; if (art && fs.existsSync(`${HOME}/${art}`)) return art; return walk(HOME).map(f => f.rel).filter(f => m[1].startsWith(f + '.')).sort((a, b) => b.length - a.length)[0] || ''; },
};
async function start() {
  if (!localStorage.wallet) { location.replace('../#open'); return; }   // The site asks for a wallet first, as it does for the download.
  await open(); fs.mkdirSync(HOME, { recursive: true });
  const store = new Store('/data'); if (!fs.existsSync('/data/assistants.json')) for (const a of store.assistants) store.saveAssistant(a, HOME);
  const chain = new Chain(), trade = new PracticeTrade(store); server = createServer({ store, trade, chain, gate: new PageGate(store, chain) });
  globalThis.fetch = (u, o) => typeof u === 'string' && u.startsWith('/api/') ? ask(u, o) : outside(u, o);
  trouble.tell = () => globalThis.toast?.('This browser could not save the last change. Free some space, or save a backup now.');
  navigator.storage?.persist?.().catch(() => {});
  for (const f of ['voice', 'dash', 'trade', 'work', 'gate', 'scene', 'learn', 'app']) { const s = document.createElement('script'); s.src = f + '.js'; s.async = false; document.body.append(s); }
}
const zh = /^zh/.test(localStorage.lang || navigator.language), say = t => { const p = document.querySelector('#wait'); if (p) p.textContent = t; };
const fail = e => { console.error(e); say(zh ? '此浏览器无法打开在线版。请关闭无痕模式，或更新浏览器后重试。' : 'The online version could not open in this browser. Leave private mode or update the browser, then try again.'); };
// Two tabs would overwrite each other's data.
if (navigator.locks) navigator.locks.request('cypherstead-online', { ifAvailable: true }, async lock => { if (!lock) { say(zh ? 'Cypherstead 已在另一个标签页中打开。请关闭那个标签页，然后刷新。' : 'Cypherstead is already open in another tab. Close that tab, then reload this one.'); return; } try { await start(); } catch (e) { fail(e); } return new Promise(() => {}); }); else start().catch(fail);
