'use strict';
// Shows a .glb made by Cypherstead. Plain WebGL: drag to turn, and it stops when nobody can see it.
function sceneView(base64) {
  const raw = Uint8Array.from(atob(base64), c => c.charCodeAt(0)), v = new DataView(raw.buffer), n = v.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + n))), bin = raw.buffer.slice(28 + n);
  const cv = h('canvas.scene', { tabIndex: 0, role: 'img', 'aria-label': L('3D preview. Drag or use the arrow keys to turn it.', '3D 预览。拖动或使用方向键旋转。') }), g = cv.getContext('webgl', { antialias: true, alpha: true });
  if (!g) { const p = h('p.hint', null, L('This browser cannot show 3D. The file still works.', '此浏览器无法显示 3D，但文件可正常使用。')); p.picture = null; return p; }
  const make = (type, text) => { const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s); return s; }, prog = g.createProgram();
  g.attachShader(prog, make(g.VERTEX_SHADER, 'attribute vec3 p,n;uniform mat4 m;uniform vec3 mid;uniform vec2 turn;uniform float far;varying vec3 N;vec3 r(vec3 a){a=vec3(a.x*cos(turn.x)+a.z*sin(turn.x),a.y,a.z*cos(turn.x)-a.x*sin(turn.x));return vec3(a.x,a.y*cos(turn.y)-a.z*sin(turn.y),a.y*sin(turn.y)+a.z*cos(turn.y));}void main(){N=r(n);vec3 q=r(p-mid);q.z-=far;gl_Position=m*vec4(q,1.);}'));
  g.attachShader(prog, make(g.FRAGMENT_SHADER, 'precision mediump float;uniform vec3 c;varying vec3 N;void main(){vec3 n=normalize(N);float s=.42+.5*max(dot(n,normalize(vec3(.5,.8,.6))),0.)+.16*max(dot(n,normalize(vec3(-.7,.2,.4))),0.);gl_FragColor=vec4(pow(c*s*1.15,vec3(1./2.2)),1.);}'));
  g.linkProgram(prog); g.useProgram(prog); g.enable(g.DEPTH_TEST); const at = k => g.getUniformLocation(prog, k), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const parts = doc.meshes[0].primitives.map(q => { const put = i => { const a = doc.accessors[i], w = doc.bufferViews[a.bufferView], b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Uint8Array(bin, w.byteOffset, w.byteLength), g.STATIC_DRAW); return b; }, a = doc.accessors[q.attributes.POSITION]; a.min.forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], a.max[i]); }); return { p: put(q.attributes.POSITION), n: put(q.attributes.NORMAL), count: a.count, c: doc.materials[q.material].pbrMetallicRoughness.baseColorFactor }; });
  const mid = lo.map((x, i) => (x + hi[i]) / 2), size = Math.hypot(...lo.map((x, i) => hi[i] - x)) / 2 || 1, far = size * 3.1, still = matchMedia('(prefers-reduced-motion:reduce)').matches; let a = .6, b = .42, own = still, raf = 0, last = 0, seen = false, hold = null;
  const draw = () => {
    const r = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), W = Math.round((r.width || 480) * k), H = Math.round((r.height || 300) * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } g.viewport(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const f = 2.6 * Math.min(1, W / H), z0 = size * .5, z1 = size * 8; g.uniformMatrix4fv(at('m'), false, [f * H / W, 0, 0, 0, 0, f, 0, 0, 0, 0, (z0 + z1) / (z0 - z1), -1, 0, 0, 2 * z0 * z1 / (z0 - z1), 0]); g.uniform3fv(at('mid'), mid); g.uniform2f(at('turn'), a, b); g.uniform1f(at('far'), far);
    for (const p of parts) { for (const [name, buf] of [['p', p.p], ['n', p.n]]) { const l = g.getAttribLocation(prog, name); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 3, g.FLOAT, false, 0, 0); } g.uniform3fv(at('c'), p.c.slice(0, 3)); g.drawArrays(g.TRIANGLES, 0, p.count); }
  };
  const spin = t => { raf = 0; if (!seen || !cv.isConnected) return; a += Math.min(.05, (t - last) / 1000) * .5; last = t; draw(); if (!own) raf = requestAnimationFrame(spin); }, wake = () => { if (!own && !raf && seen) { last = performance.now(); raf = requestAnimationFrame(spin); } else if (seen) draw(); };
  new IntersectionObserver(l => { seen = l[0].isIntersecting; wake(); }).observe(cv); new ResizeObserver(() => seen && draw()).observe(cv);
  const turn = (x, y) => { own = true; a += x; b = Math.max(-.3, Math.min(1.5, b + y)); draw(); };
  cv.onpointerdown = e => { hold = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { if (!hold) return; turn((e.clientX - hold[0]) * .01, (e.clientY - hold[1]) * .01); hold = [e.clientX, e.clientY]; }; cv.onpointerup = cv.onpointercancel = () => { hold = null; };
  cv.onkeydown = e => { const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (k) { e.preventDefault(); turn(...k); } };
  cv.picture = () => { draw(); return new Promise(r => cv.toBlob(r, 'image/png')); }; return cv;
}
