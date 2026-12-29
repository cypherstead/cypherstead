export { Buffer } from './buffer.mjs';
export const process = { env: {}, pid: 1, platform: 'web' };
// Node timers can be told not to keep the program alive. A page has no use for that.
const wrap = id => ({ id, unref() { return this; } });
export const setInterval = (f, ms) => wrap(globalThis.setInterval(f, ms)), setTimeout = (f, ms) => wrap(globalThis.setTimeout(f, ms)), clearInterval = t => globalThis.clearInterval(t?.id), clearTimeout = t => globalThis.clearTimeout(t?.id);
