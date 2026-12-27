'use strict';
// A small program that the tests of Test Record watch: one window in one flat colour with a counter, so that pictures differ
// and still tell whose window it is. Every copy of it is a program file of its own, as with real coded apps.
// Commands come in over a local address that it prints: title/<text>, second, still, move, bar, quit, crash.
const { app, BrowserWindow } = require('electron'); const path = require('path');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; }; const name = arg('name', 'Sample'); const colour = arg('colour', '#c82828'); const [x, y] = arg('at', '40,40').split(',').map(Number);
app.setPath('userData', path.join(app.getPath('temp'), `burst-sample-${process.pid}`)); app.on('session-created', (s) => { s.setSpellCheckerLanguages([]); s.setSpellCheckerEnabled(false); }); app.on('window-all-closed', () => {});
const page = (still) => `data:text/html,${encodeURIComponent(`<body style="margin:0;background:${colour};overflow:hidden"><p id="n" style="font:700 60px sans-serif;color:#fff;margin:110px 30px">0</p><script>let n=0;${still ? '' : 'setInterval(()=>{document.getElementById("n").textContent=++n},500)'}</script>`)}`;
let main = null; let second = null;
async function open(title, at, size, still) { const w = new BrowserWindow({ show: false, x: at[0], y: at[1], width: size[0], height: size[1], frame: false, roundedCorners: false, hasShadow: false, backgroundColor: colour, title, webPreferences: { backgroundThrottling: false } }); w.on('page-title-updated', (e) => e.preventDefault()); await w.loadURL(page(still)); w.showInactive(); return w; }
const cmds = { title(t) { main.setTitle(decodeURIComponent(t)); }, async second() { second = await open(`${name} settings`, [x + 60, y + 60], [200, 150]); }, async still() { await main.loadURL(page(true)); }, move() { const [l, h] = main.getPosition(); main.setPosition(l + 20, h + 20); }, bar() { main.setPosition(40, 40); /* all of the bar on the screen: only what can be seen is recorded, and GitHub's screen is 1024 wide */ main.setSkipTaskbar(true); main.setAlwaysOnTop(true); main.setShape([{ x: 0, y: 220, width: 480, height: 100 }]); }, front() { main.moveTop(); main.focus(); }, quit() { setTimeout(() => app.exit(0), 50); }, crash() { setTimeout(() => process.exit(3), 50); } };
app.whenReady().then(async () => {
  main = await open(name, [x, y], [480, 320]); void second;
  const srv = require('http').createServer(async (q, r) => { let o = {}; try { const [c, ...v] = q.url.slice(1).split('/'); await cmds[c](v.join('/')); } catch (e) { o = { error: e.message }; } r.end(JSON.stringify(o)); }); srv.listen(0, '127.0.0.1', () => process.stdout.write(`SAMPLE ${srv.address().port}\n`));
});
setTimeout(() => app.exit(0), Number(process.env.PATTERN_LIFE_MS) || 600000); // never outlives the test
