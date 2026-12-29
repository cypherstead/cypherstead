// Paths with forward slashes only.
export const sep = '/', isAbsolute = p => p.startsWith('/');
const tidy = p => { const abs = isAbsolute(p), out = []; for (const x of p.split('/')) if (x === '..') { if (out.length && out.at(-1) !== '..') out.pop(); else if (!abs) out.push(x); } else if (x && x !== '.') out.push(x); return (abs ? '/' : '') + out.join('/') || (abs ? '/' : '.'); };
export const join = (...p) => tidy(p.filter(Boolean).join('/')), resolve = (...p) => { let r = ''; for (const x of p) r = isAbsolute(x) ? x : r + '/' + x; return tidy(isAbsolute(r) ? r : '/' + r); };
export const basename = (p, ext = '') => { const b = p.split('/').filter(Boolean).at(-1) || ''; return ext && b !== ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; }, dirname = p => { const i = tidy(p).lastIndexOf('/'); return i > 0 ? tidy(p).slice(0, i) : i === 0 ? '/' : '.'; };
export const extname = p => { const b = basename(p), i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; }, parse = p => ({ root: isAbsolute(p) ? '/' : '', base: basename(p) });
export const relative = (a, b) => { const x = resolve(a).split('/').filter(Boolean), y = resolve(b).split('/').filter(Boolean); let i = 0; while (i < x.length && x[i] === y[i]) i++; return [...x.slice(i).map(() => '..'), ...y.slice(i)].join('/'); };
export default { sep, isAbsolute, join, resolve, basename, dirname, extname, parse, relative };
