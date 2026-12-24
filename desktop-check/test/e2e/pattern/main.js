'use strict';
// A separate program that only shows test pictures: a pattern over the whole main screen, and one small window. The
// tests capture these and nothing else. Commands come in over a local
// address that it prints (a Windows desktop program can't read stdin): cover, uncover, window, move, resize, close, quit, and open/<name> and so on for named sample windows.
const { app, BrowserWindow, screen, globalShortcut } = require('electron');
const path = require('path');
app.setPath('userData', path.join(app.getPath('temp'), `burst-pattern-${process.pid}`));
if (process.platform === 'darwin') app.dock?.hide();
let cover = null; let small = null; const say = (o) => process.stdout.write(`PATTERN ${JSON.stringify(o)}\n`);
const opts = { show: false, frame: false, focusable: process.platform === 'linux', /* on X11 a window that can't take focus floats over everything */ skipTaskbar: true, hasShadow: false, roundedCorners: false, enableLargerThanScreen: true, webPreferences: { backgroundThrottling: false } };
const load = (w, name) => w.loadFile(path.join(__dirname, 'pattern.html'), { query: { name } }).then(() => new Promise((r) => setTimeout(r, 400)));
const SAMPLES = { tall: { x: 40, y: 40, width: 360, height: 640 }, red: { x: 40, y: 40 }, green: { x: 660, y: 40 }, blue: { x: 40, y: 480 }, private: process.platform === 'linux' ? { x: 660, y: 480 } : { x: 160, y: 60 } /* covers half of red; X11 has no picture of covered parts */, vault: { x: 700, y: 500 } }; const open = new Map();
const COLOURS = { red: '#c82828', green: '#1e8c3c', blue: '#2846c8', private: '#f0d21e', vault: '#8c5028', tall: '#2846c8' }; // also behind the page: a closing window shows its background for a moment
/** Sample programs for the tests of several apps: one flat colour each, so a picture tells whose window it is. */
const samples = {
  async open(n) { const at = SAMPLES[n]; const w = new BrowserWindow({ ...opts, focusable: true, skipTaskbar: false, minimizable: true, width: 480, height: 320, ...at, backgroundColor: COLOURS[n], title: `Sample ${n}` }); w.on('page-title-updated', (e) => e.preventDefault()); open.set(n, w); if (process.platform !== 'darwin') w.setAlwaysOnTop(true, 'screen-saver'); await w.loadFile(path.join(__dirname, 'sample.html'), { query: { name: n } }); w.showInactive(); await new Promise((r) => setTimeout(r, 400)); w.moveTop(); return { bounds: w.getBounds() }; },
  /** On the Mac a window only comes before those of other programs when its own program is the one in front. */
  async front(n) { if (process.platform === 'darwin') { app.focus({ steal: true }); await new Promise((r) => setTimeout(r, 300)); } open.get(n).moveTop(); await new Promise((r) => setTimeout(r, 500)); return {}; },
  async shut(n) { open.get(n).destroy(); open.delete(n); return {}; },
  async minimize(n) { open.get(n).minimize(); await new Promise((r) => setTimeout(r, 1200)); return { minimized: open.get(n).isMinimized() }; },
  async state(n) { const w = open.get(n); return { minimized: w.isMinimized(), focused: w.isFocused(), visible: w.isVisible() }; },
  async size(n) { open.get(n).setSize(600, 320); return { bounds: open.get(n).getBounds() }; },
};
let screens = [];
const cmds = {
  /** Every screen in one flat colour of its own, in the order of the list of screens. */
  async screens() {
    const names = ['red', 'green', 'blue']; const list = screen.getAllDisplays();
    screens = list.map((d) => new BrowserWindow({ ...opts, ...(process.platform === 'linux' ? { type: 'desktop' } : {}), ...d.bounds, title: 'Pattern screen' })); await Promise.all(screens.map((w, i) => w.loadFile(path.join(__dirname, 'sample.html'), { query: { name: names[i % 3] } })));
    for (const [i, w] of screens.entries()) { if (process.platform !== 'linux') w.setAlwaysOnTop(true, 'screen-saver'); w.showInactive(); w.setBounds(list[i].bounds); } await new Promise((r) => setTimeout(r, 1000)); return { colours: Object.fromEntries(list.map((d, i) => [String(d.id), names[i % 3]])) };
  },
  async unscreens() { for (const w of screens) if (!w.isDestroyed()) w.destroy(); screens = []; return {}; },
  async cover() { const d = screen.getPrimaryDisplay(); cover = new BrowserWindow({ ...opts, ...(process.platform === 'linux' ? { type: 'desktop' } : {}), ...d.bounds, title: 'Pattern cover' }); if (process.platform !== 'linux') cover.setAlwaysOnTop(true, 'screen-saver'); await load(cover, 'cover'); cover.showInactive(); cover.setBounds(d.bounds); return { bounds: cover.getBounds(), display: d.bounds, scale: d.scaleFactor, id: String(d.id) }; },
  async uncover() { if (cover) cover.destroy(); cover = null; return {}; },
  async window() { small = new BrowserWindow({ ...opts, ...(process.platform === 'win32' ? { focusable: true, skipTaskbar: false } : {}), /* Windows records ordinary windows, not special ones like the cover */ x: 120, y: 140, width: 480, height: 320, title: 'Pattern window' }); small.on('page-title-updated', (e) => e.preventDefault()); if (process.platform === 'linux') small.setAlwaysOnTop(true, 'screen-saver'); /* a Mac lists only normal windows */ await load(small, 'window'); small.showInactive(); return { bounds: small.getBounds() }; },
  /** An ordinary window over the whole main screen, like a game; and on a Mac, the system's own full screen. */
  async game() { const d = screen.getPrimaryDisplay(); if (process.platform === 'darwin') app.focus({ steal: true }); const g = new BrowserWindow({ ...opts, focusable: true, ...d.bounds, backgroundColor: COLOURS.green, title: 'Sample game' }); open.set('game', g); g.on('page-title-updated', (e) => e.preventDefault()); await g.loadFile(path.join(__dirname, 'sample.html'), { query: { name: 'green' } }); g.show(); g.setBounds(d.bounds); g.moveTop(); await new Promise((r) => setTimeout(r, 700)); return { bounds: g.getBounds(), display: d.bounds }; },
  async gameFull() { open.get('game').destroy(); const g = new BrowserWindow({ show: true, width: 800, height: 600, backgroundColor: COLOURS.green, title: 'Sample game' }); open.set('game', g); g.on('page-title-updated', (e) => e.preventDefault()); await g.loadFile(path.join(__dirname, 'sample.html'), { query: { name: 'green' } }); const there = new Promise((r) => { g.once('enter-full-screen', () => r(true)); setTimeout(() => r(false), 8000); }); g.setFullScreen(true); const ok = await there; await new Promise((r) => setTimeout(r, 700)); return { full: ok, bounds: g.getBounds() }; },
  async gameEnd() { const g = open.get('game'); if (g.isFullScreen()) { const gone = new Promise((r) => { g.once('leave-full-screen', r); setTimeout(r, 6000); }); g.setFullScreen(false); await gone; } g.destroy(); open.delete('game'); return {}; },
  async move() { small.setPosition(260, 220); return { bounds: small.getBounds() }; },
  async resize() { small.setSize(600, 320); return { bounds: small.getBounds() }; },
  async close() { small.destroy(); small = null; return {}; },
  async takeKey() { return { ok: globalShortcut.register('CommandOrControl+Alt+F10', () => {}) }; },
  async quit() { setTimeout(() => app.exit(0), 50); return {}; },
};
app.on('session-created', (s) => { s.setSpellCheckerLanguages([]); s.setSpellCheckerEnabled(false); }); // or it fetches a dictionary
app.on('window-all-closed', () => {});
app.whenReady().then(() => {
  let chain = Promise.resolve();
  const srv = require('http').createServer((q, r) => { const c = q.url.slice(1); chain = chain.then(async () => { let o; try { const [k, n] = c.split('/'); o = { done: c, ...(await (n ? samples[k](n) : cmds[k]())) }; } catch (e) { o = { done: c, error: e.message }; } r.end(JSON.stringify(o)); }); });
  srv.listen(0, '127.0.0.1', () => say({ ready: true, port: srv.address().port }));
});
setTimeout(() => app.exit(0), Number(process.env.PATTERN_LIFE_MS) || 300000); // never outlives the test
