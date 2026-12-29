// Builds ../app from the desktop app: same engine, same screens, everything in the visitor's browser.
// node online/build.mjs <folder of the app> <path to esbuild>
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const here = import.meta.dirname.replaceAll('\\', '/'), A = path.resolve(process.argv[2] || here + '/../..').replaceAll('\\', '/'), esbuild = (await import(process.argv[3] ? pathToFileURL(process.argv[3]).href : 'esbuild')).default;
const out = here + '/../app', read = f => fs.readFileSync(`${A}/${f}`, 'utf8');
const seeds = { '/app/src/picks.json': read('src/picks.json') }; for (const f of ['scam-en.csv', 'scam-zh.csv']) seeds['/app/src/samples/' + f] = read('src/samples/' + f);
const SERVICES = [['openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1', 'deepseek/deepseek-v4.1-flash-1214', 'openrouter.ai/keys'], ['deepseek', 'DeepSeek', 'https://api.deepseek.com', 'deepseek-flash', 'platform.deepseek.com'], ['claude', 'Claude', 'https://api.anthropic.com/v1', 'claude-haiku-5-5', 'platform.claude.com'], ['openai', 'OpenAI', 'https://api.openai.com/v1', '', 'platform.openai.com'], ['qwen', 'Qwen (Alibaba)', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', '', 'Alibaba Cloud Model Studio'], ['minimax', 'MiniMax', 'https://api.minimax.io/v1', '', 'platform.minimax.io'], ['grok', 'Grok (xAI)', 'https://api.x.ai/v1', '', 'console.x.ai']].map(([id, name, url, model, keys]) => ({ id, name, url, model, keys }));
// Every change must match exactly once, so a change in the app can never be missed without a word.
const patch = (name, text, list) => { for (const [a, b] of list) { const n = text.split(a).length - 1; if (n !== 1) throw new Error(`${name}: found ${n} times: ${a.slice(0, 90)}`); text = text.replace(a, () => b); } return text; };
const between = (name, text, a, b, put) => { const i = text.indexOf(a), j = text.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`${name}: missing ${a}`); return text.slice(0, i) + put + text.slice(j); };
const browser = t => t.replaceAll('on this PC', 'in this browser').replaceAll('this PC', 'this browser').replaceAll('在这台电脑上', '在这个浏览器中').replaceAll('这台电脑', '这个浏览器');

const shims = { 'node:fs': 'fs', 'node:os': 'os', 'node:path': 'path', 'node:zlib': 'zlib', 'node:crypto': 'crypto', 'node:http': 'http' };
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
await esbuild.build({
  entryPoints: [here + '/core.mjs'], outfile: out + '/core.js', bundle: true, format: 'iife', platform: 'browser', target: ['chrome111', 'safari16.4', 'firefox115'], minify: true, legalComments: 'none', inject: [here + '/shim/globals.mjs'],
  define: { 'import.meta.url': '"https://x/app/src/x.mjs"', 'import.meta.dirname': '"/app/src"' },
  plugins: [{ name: 'browser', setup(b) {
    b.onResolve({ filter: /^node:/ }, a => { if (!shims[a.path]) throw new Error('No browser version of ' + a.path); return { path: path.resolve(here, 'shim', shims[a.path] + '.mjs') }; });
    b.onResolve({ filter: /^app\// }, a => ({ path: path.resolve(A, 'src', a.path.slice(4)) }));
    b.onResolve({ filter: /\/voice\.mjs$/ }, () => ({ path: path.resolve(here, 'shim/voice.mjs') }));
    b.onResolve({ filter: /^virtual:files$/ }, () => ({ path: 'files', namespace: 'v' }));
    b.onLoad({ filter: /.*/, namespace: 'v' }, () => ({ contents: JSON.stringify(seeds), loader: 'json' }));
    // Old folder names from earlier versions mean nothing in a browser.
    b.onLoad({ filter: /[\\/]src[\\/]store\.mjs$/ }, a => ({ contents: between('store.mjs', fs.readFileSync(a.path, 'utf8'), 'export const homeDir', '\nexport class Store', "export const homeDir = () => '/data';").replace(/process\.env\.\w+ \|\| /g, ''), loader: 'js' }));
    b.onLoad({ filter: /[\\/]src[\\/]api\.mjs$/ }, a => ({ contents: between('api.mjs', fs.readFileSync(a.path, 'utf8'), 'export const SERVICES', 'export function checkApi', `export const SERVICES = ${JSON.stringify(SERVICES)};\n`), loader: 'js' }));
  } }],
});

let app = read('public/app.js');
app = between('app.js', app, 'function address(s, set) {', 'function apiCards', `const address = () => '';\n`);
app = patch('app.js', app, [
  [`, ['voice', 'audio-lines', L('Voice', '语音')]`, ''],
  [`throw new Error(L('Cypherstead has stopped. Start it again.', 'Cypherstead 已停止，请重新启动。'))`, `throw new Error(L('Something went wrong. Reload the page.', '出了点问题，请刷新页面。'))`],
  ['a.folder ? `${a.folder} · ${a.files} ${L(\'files\', \'个文件\')}`', "a.folder ? `${L('Folder in this browser', '此浏览器中的文件夹')} · ${a.files} ${L('files', '个文件')}`"],
  [`accept: '.txt,.md,.csv,.tsv,.json,.html,.docx,.xlsx,.log,.xml,.yml'`, 'accept: WEB.accept'],
  ['input, add, mic, send);', 'input, add, send);'],
  [`d.open = true; return d;`, `d.open = true; const made = r?.ok && ['write_file', 'make_graphic', 'make_scene'].includes(name) && WEB.find(r.text); return made ? h('div.made', null, d, h('button.btn', { type: 'button', onclick: act(() => save(made.split('/').pop(), WEB.open(made), 'application/octet-stream')) }, icon('download'), L('Download ', '下载 ') + made.split('/').pop())) : d;`],
  [`folder = h('input', { value: a.folder, spellcheck: false, placeholder: 'C:\\\\Users\\\\...\\\\Documents\\\\notes' });`, 'folder = { value: a.folder || WEB.home };'],
  [`h('p', null, L('The only place on your PC it can see. Hidden files and passwords in .env files stay closed.', '它在你电脑上唯一能看到的地方。隐藏文件和 .env 里的密码不会被读取。')), field(L('Full path', '完整路径'), '', folder), h('button.btn', { type: 'button', onclick: act(async () => { folder.value = (await api('folder', {})).folder; toast(L('Folder ready. Press Save.', '文件夹已就绪，请点“保存”。')); }) }, icon('folder-open'), L('Make a new folder for me', '帮我新建一个文件夹'))`, `h('p', null, L('A folder inside this browser, shared by your assistants. They can see only the files you add here, never the rest of your computer.', '这个浏览器里的文件夹，由你的助手共用。它们只能看到你添加的文件，看不到电脑上的其他内容。')), fileList()`],
  ['function memoryPage() {', `function fileList() {
  const box = h('div.stack'), draw = () => { const list = WEB.list(); box.replaceChildren(h('div.line', null, h('button.btn', { type: 'button', onclick: () => pick.click() }, icon('upload'), L('Add files', '添加文件')), pick), list.length ? h('ul.list', null, list.map(f => h('li', null, h('span', null, f.rel, h('small', null, f.size < 1024 ? f.size + ' B' : f.size < 1048576 ? Math.round(f.size / 1024) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB')), h('button.btn', { type: 'button', 'aria-label': L('Download ', '下载 ') + f.rel, onclick: act(() => save(f.rel.split('/').pop(), WEB.open(f.rel), 'application/octet-stream')) }, icon('download')), h('button.btn.bad', { type: 'button', 'aria-label': L('Delete ', '删除 ') + f.rel, onclick: () => sure(L('Delete this file?', '删除这个文件？'), L(\`"\${f.rel}" is removed from this browser for good.\`, \`“\${f.rel}”将从此浏览器中永久删除。\`), L('Delete', '删除'), async () => { WEB.remove(f.rel); await refresh(); draw(); }) }, icon('trash-2'))))) : h('p.hint', null, L('No files yet. Add one, or ask your assistant to make one.', '还没有文件。添加一个，或让助手制作一个。'))); };
  const pick = h('input', { type: 'file', multiple: true, hidden: true, accept: WEB.accept, 'aria-label': L('Add files', '添加文件'), onchange: act(async e => { const l = [...e.target.files]; e.target.value = ''; for (const f of l) { if (f.size > 10e6) throw new Error(L(\`\${f.name} is too large. The limit is 10 MB.\`, \`\${f.name} 太大，上限为 10 MB。\`)); WEB.add(f.name, await f.arrayBuffer()); } await refresh(); draw(); toast(L('Added ✓', '已添加 ✓')); }) });
  draw(); return box;
}
function memoryPage() {`],
  [`One file with your chats, memory and assistants. API keys and folder paths stay out. Keep it private.', '一个文件，包含你的对话、记忆和助手。不含 API 密钥和文件夹路径。请妥善保管。'`, `One file with your chats, memory and assistants. API keys and the files in your folder are not in it. It also opens in the app on your PC.', '一个文件，包含你的对话、记忆和助手，不含 API 密钥和文件夹里的文件。也可以在电脑版应用中打开。'`],
  [`L('Everything is in this folder:', '所有内容都在这个文件夹：') + ' ' + S.data`, `L('Everything is kept by this browser on this device, never on our server. Clearing the data of this site removes it, so save a backup now and then.', '所有内容都由此浏览器保存在这台设备上，不会存到我们的服务器。清除本站数据会将其删除，请定期保存备份。')`],
  ['function modelPage(tab = S.settings.provider) {', `function modelPage(tab = S.settings.provider === 'ollama' && WEB.own ? 'ollama' : 'api') {`],
  [`L('Smarter, for a small fee. Your chat leaves this PC.', '更聪明，费用不高，但对话会离开这台电脑。')`, `L('The quickest start. Needs a key from the service.', '最快的开始方式，需要服务商的密钥。')`],
  [`L('Private and free. Needs a decent computer.', '私密且免费，需要性能尚可的电脑。')`, `L('Private and free. Needs Ollama and one setting.', '私密且免费，需要 Ollama 和一项设置。')`],
  [`L('Start Ollama first', '请先启动 Ollama')`, `L('Use Ollama on this PC', '使用这台电脑上的 Ollama')`],
  [`h('p', null, L('Ollama is the free app that runs models on your PC. Get it from ollama.com/download, open it, then check again.', 'Ollama 是在电脑上运行模型的免费软件。从 ollama.com/download 下载并打开，然后重新检查。')), h('p.hint', null, e.error)`, `h('p', null, L('Ollama is the free app that runs models on your PC. It has to allow this website first. Quit Ollama, start it with this setting, then press Connect. Your browser may ask for permission.', 'Ollama 是在电脑上运行模型的免费软件，需要先允许本网站访问。请退出 Ollama，用以下设置启动，然后点“连接”。浏览器可能会请求许可。')), h('pre', null, h('code', null, (/Win/.test(navigator.userAgent) ? '$env:OLLAMA_ORIGINS="' + location.origin + '"; ollama serve' : 'OLLAMA_ORIGINS=' + location.origin + ' ollama serve'))), h('p.hint', null, L('Safari does not allow this. Use Chrome, Edge or Firefox, or the app on your PC.', 'Safari 不支持此功能，请使用 Chrome、Edge、Firefox 或电脑版应用。'))`],
  [`onclick: act(async () => { await refresh(); modelPage('ollama'); if (!S.engine.ok)`, `onclick: act(async () => { WEB.allowOwn(); await refresh(); modelPage('ollama'); if (!S.engine.ok)`],
  [`L('Check again', '重新检查'))), address`, `L('Connect', '连接'))), address`],
  ["L(`Make a key at ${x.keys}. It stays on this PC.`, `在 ${x.keys} 创建密钥，密钥只保存在这台电脑上。`) : L('It stays on this PC.', '只保存在这台电脑上。')", "L(`Make a key at ${x.keys}. It is kept in this browser and sent only to that service.${S.passcode ? '' : ' Set a passcode on the Memory page to encrypt it.'}`, `在 ${x.keys} 创建密钥。密钥保存在此浏览器中，只会发送给该服务。${S.passcode ? '' : '在“记忆”页设置密码即可加密。'}`) : ''"],
  ["save && h('p', null, m.target)", "save && h('p', null, m.target.replace(WEB.home + '/', ''))"],
  [`With the small engine on this PC', '使用这台电脑上的小型引擎'`, `With the small engine in this browser', '使用此浏览器中的小型引擎'`],
  [`It always runs on this PC.`, `It always runs in this browser.`], [`始终在这台电脑上运行`, `始终在这个浏览器中运行`],
]);
let dash = patch('dash.js', read('public/dash.js'), [
  [` [S.voice.ready, 'mic', L('Turn on voice', '开启语音'), L('Talk instead of typing', '用说话代替打字'), () => go('voice')],`, ''],
  [`[!!a.folder && !a.missing, 'folder-open', L('Connect a folder', '连接文件夹'), L('So it can read your files', '让它能读取你的文件'), () => part('folder')]`, `[a.files > 0, 'folder-open', L('Add a file', '添加文件'), L('Something it can read for you', '让它帮你读取的内容'), () => part('folder')], [S.passcode, 'lock-keyhole', L('Set a passcode', '设置密码'), L('Encrypts your keys', '加密你的密钥'), () => passDialog('set')]`],
]);
let trade = read('public/trade.js');
trade = between('trade.js', trade, 'function connectCard() {', '// Opens a chat with', `const connectCard = () => h('div.card', { id: 'connect' }, h('h2', null, L('Trading for real', '真实交易')), h('p', null, L('Online you trade practice money only. Exchange keys do not belong in a web page, so the test network and real orders are in the app on your PC.', '在线版只使用模拟资金。交易所密钥不应放在网页里，因此测试网和真实订单只在电脑版应用中提供。')), h('div.line', null, h('a.btn', { href: '../#start' }, icon('download'), L('Get the app', '获取应用'))));\n`);
trade = patch('trade.js', trade, [
  ['Object.keys(MODE).map(m => h(', `['paper'].map(m => h(`], ['as long as Cypherstead is running', 'as long as this tab is open'], ['只要 Cypherstead 在运行，', '只要这个标签页开着，'],
  ['then trade when you are ready. You can lose money.', 'then trade for real in the app on your PC. Real trading can lose money.'], ['准备好后再交易。你可能会亏钱。', '准备好后在电脑版应用中真实交易。真实交易可能亏钱。'],
  ['Chats and memory stay plain files on this PC.', 'Chats and memory are not encrypted; this browser keeps them as they are.'], ['对话和记忆仍以普通文件保存在这台电脑上。', '对话和记忆不加密，由此浏览器原样保存。'],
]);
const work = patch('work.js', read('public/work.js'), [['while Cypherstead is running', 'while this tab is open'], ['只要 Cypherstead 在运行，', '只要这个标签页开着，']]);
const gate = between('gate.js', read('public/gate.js'), 'function doorCard() {', 'async function gatePage() {', `const doorCard = () => h('div.card', { id: 'gate-door' }, h('h2', null, L('Connect another agent', '连接其他代理')), h('p', null, L('Other agents cannot reach a browser tab. The hosted gate gives them an address and a key of their own. It keeps its own rules and receipts, apart from the ones on this page.', '其他代理无法访问浏览器标签页。在线大门会为它们提供专属地址和密钥，并单独保存自己的规则和回执，与此页面分开。')), h('div.line', null, h('a.btn.main', { href: '../hosted.html' }, icon('key'), L('Open the hosted gate', '打开在线大门'))));\n`);
const files = { 'app.js': app, 'dash.js': browser(dash), 'trade.js': browser(trade), 'work.js': browser(work), 'gate.js': browser(gate), 'scene.js': read('public/scene.js'), 'learn.js': browser(read('public/learn.js')), 'voice.js': read('public/voice.js') };
for (const [f, t] of Object.entries(files)) fs.writeFileSync(`${out}/${f}`, (await esbuild.transform(t, { minify: false, minifyWhitespace: true, charset: 'utf8' })).code);
fs.writeFileSync(out + '/app.css', read('public/app.css') + `
#wait{margin:auto;padding:24px;max-width:46ch;text-align:center}.made{display:grid;gap:8px;justify-items:start}a.btn{text-decoration:none}
`);
let html = read('public/index.html').replace(/(?:<script src="[a-z]+\.js"><\/script>\s*)+/, '<script src="core.js"></script>\n');
html = patch('index.html', html, [['<title>Cypherstead</title>', '<title>Cypherstead online</title>\n<meta name="description" content="Your private agent, running inside your own browser.">\n<meta name="robots" content="noindex">']]).replace(/(<main id="main"[^>]*>)/, '$1<p id="wait" role="status">Opening…</p>');
if (!html.includes('id="wait"') || html.split('<script').length !== 2) throw new Error('index.html has changed.');
fs.writeFileSync(out + '/index.html', html);
for (const d of ['img', 'fonts']) fs.cpSync(`${A}/public/${d}`, `${out}/${d}`, { recursive: true });
console.log('core', Math.round(fs.statSync(out + '/core.js').size / 1024), 'KB');
