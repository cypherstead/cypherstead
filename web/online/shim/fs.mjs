// A small disk inside the browser. It lives in memory and every change is copied to IndexedDB on this device.
import { Buffer } from './buffer.mjs';
import * as path from './path.mjs';
const files = new Map(), fixed = new Map(); let db = null, line = Promise.resolve();
export const trouble = { tell: null };
const no = (code, p) => Object.assign(new Error(`${code}: ${p}`), { code }), key = p => typeof p === 'string' ? path.resolve(p) : new URL(p).pathname;
const keep = (p, v) => { if (db) line = line.then(() => new Promise((ok, bad) => { const t = db.transaction('files', 'readwrite'), s = t.objectStore('files'); v ? s.put(v, p) : s.delete(p); t.oncomplete = ok; t.onerror = t.onabort = () => bad(t.error); })).catch(e => trouble.tell?.(e)); };
const set = (p, v) => { files.set(p, v); keep(p, v); }, get = p => files.get(p) || fixed.get(p), under = d => d === '/' ? '/' : d + '/';
export const seed = o => { for (const [p, t] of Object.entries(o)) fixed.set(p, { data: Buffer.from(t), time: 0 }); };
export const settled = () => line;
export async function open(name = 'cypherstead') {
  db = await new Promise((ok, bad) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  await new Promise((ok, bad) => { const r = db.transaction('files').objectStore('files').openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return ok(); files.set(c.key, c.value); c.continue(); }; r.onerror = () => bad(r.error); });
}
const fs = {
  existsSync: p => { p = key(p); return p === '/' || !!get(p); },
  readFileSync(p, e) { p = key(p); const f = get(p); if (!f || f.dir) throw no(f ? 'EISDIR' : 'ENOENT', p); const b = Buffer.from(f.data); return e ? b.toString(e) : b; },
  writeFileSync(p, v, o) { p = key(p); const old = get(p); if (old?.dir) throw no('EISDIR', p); if (old && o?.flag === 'wx') throw no('EEXIST', p); if (!fs.existsSync(path.dirname(p))) throw no('ENOENT', p); set(p, { data: new Uint8Array(typeof v === 'string' ? Buffer.from(v) : v), time: Date.now() }); },
  mkdirSync(p, o) { p = key(p); if (get(p)?.dir) { if (o?.recursive) return; throw no('EEXIST', p); } if (get(p)) throw no('EEXIST', p); const up = path.dirname(p); if (!fs.existsSync(up)) { if (!o?.recursive) throw no('ENOENT', p); fs.mkdirSync(up, o); } set(p, { dir: true, time: Date.now() }); },
  renameSync(a, b) { a = key(a); b = key(b); const f = files.get(a); if (!f || f.dir) throw no('ENOENT', a); set(b, f); files.delete(a); keep(a); },
  copyFileSync(a, b) { fs.writeFileSync(b, fs.readFileSync(a)); },
  rmSync(p, o) { p = key(p); if (!files.has(p)) { if (o?.force) return; throw no('ENOENT', p); } files.delete(p); keep(p); },
  readdirSync(p, o) { p = key(p); if (p !== '/' && !get(p)?.dir) throw no('ENOENT', p); const u = under(p), out = []; for (const [k, f] of files) if (k.startsWith(u) && !k.slice(u.length).includes('/')) out.push(o?.withFileTypes ? { name: k.slice(u.length), isDirectory: () => !!f.dir, isFile: () => !f.dir, isSymbolicLink: () => false } : k.slice(u.length)); return out; },
  statSync(p) { p = key(p); const f = p === '/' ? { dir: true, time: 0 } : get(p); if (!f) throw no('ENOENT', p); return { size: f.data?.length || 0, mtimeMs: f.time, isDirectory: () => !!f.dir, isFile: () => !f.dir, isSymbolicLink: () => false }; },
  lstatSync: p => fs.statSync(p), realpathSync: { native(p) { p = key(p); if (!fs.existsSync(p)) throw no('ENOENT', p); return p; } },
};
export default fs;
