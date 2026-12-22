'use strict';
// A separate program that only shows test pictures: a pattern over the whole main screen, and one small window. The
// tests capture these and nothing else. Commands come in over a local
// address that it prints (a Windows desktop program can't read stdin): cover, uncover, window, move, resize, close, quit.
const { app, BrowserWindow, screen, globalShortcut } = require('electron');
const path = require('path');
app.setPath('userData', path.join(app.getPath('temp'), `burst-pattern-${process.pid}`));
if (process.platform === 'darwin') app.dock?.hide();
let cover = null; let small = null; const say = (o) => process.stdout.write(`PATTERN ${JSON.stringify(o)}\n`);
const opts = { show: false, frame: false, focusable: process.platform === 'linux', /* on X11 a window that can't take focus floats over everything */ skipTaskbar: true, hasShadow: false, roundedCorners: false, enableLargerThanScreen: true, webPreferences: { backgroundThrottling: false } };
const load = (w, name) => w.loadFile(path.join(__dirname, 'pattern.html'), { query: { name } }).then(() => new Promise((r) => setTimeout(r, 400)));
const cmds = {
  async cover() { const d = screen.getPrimaryDisplay(); cover = new BrowserWindow({ ...opts, ...(process.platform === 'linux' ? { type: 'desktop' } : {}), ...d.bounds, title: 'Pattern cover' }); if (process.platform !== 'linux') cover.setAlwaysOnTop(true, 'screen-saver'); await load(cover, 'cover'); cover.showInactive(); cover.setBounds(d.bounds); return { bounds: cover.getBounds(), display: d.bounds, scale: d.scaleFactor, id: String(d.id) }; },
  async uncover() { if (cover) cover.destroy(); cover = null; return {}; },
  async window() { small = new BrowserWindow({ ...opts, ...(process.platform === 'win32' ? { focusable: true, skipTaskbar: false } : {}), /* Windows records ordinary windows, not special ones like the cover */ x: 120, y: 140, width: 480, height: 320, title: 'Pattern window' }); small.on('page-title-updated', (e) => e.preventDefault()); if (process.platform === 'linux') small.setAlwaysOnTop(true, 'screen-saver'); /* a Mac lists only normal windows */ await load(small, 'window'); small.showInactive(); return { bounds: small.getBounds() }; },
  async move() { small.setPosition(260, 220); return { bounds: small.getBounds() }; },
  async resize() { small.setSize(600, 320); return { bounds: small.getBounds() }; },
  async close() { small.destroy(); small = null; return {}; },
  async takeKey() { return { ok: globalShortcut.register('CommandOrControl+Alt+F10', () => {}) }; },
  async quit() { setTimeout(() => app.exit(0), 50); return {}; },
};
app.on('window-all-closed', () => {});
app.whenReady().then(() => {
  let chain = Promise.resolve();
  const srv = require('http').createServer((q, r) => { const c = q.url.slice(1); chain = chain.then(async () => { let o; try { o = { done: c, ...(await cmds[c]()) }; } catch (e) { o = { done: c, error: e.message }; } r.end(JSON.stringify(o)); }); });
  srv.listen(0, '127.0.0.1', () => say({ ready: true, port: srv.address().port }));
});
setTimeout(() => app.exit(0), 300000); // never outlives the test
