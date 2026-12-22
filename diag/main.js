'use strict';
// Temporary experiment: which windows can a page record on this Windows version, with which capture method?
const { app, BrowserWindow, desktopCapturer } = require('electron'); const { spawn } = require('child_process');
const off = process.env.OFF; if (off) app.commandLine.appendSwitch('disable-features', off); const on = process.env.ON; if (on) app.commandLine.appendSwitch('enable-features', on);
app.setPath('userData', require('path').join(app.getPath('temp'), 'diag' + process.pid)); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const mk = async (title, o) => { const w = new BrowserWindow({ x: 60, y: 60, width: 480, height: 320, title, show: false, ...o }); w.on('page-title-updated', (e) => e.preventDefault()); await w.loadURL('data:text/html,<body style="background:teal">x'); w.showInactive(); return w; };
  await mk('W plain', {}); await mk('W frameless', { frame: false }); await mk('W nofocus', { frame: false, focusable: false }); await mk('W skiptaskbar', { skipTaskbar: true }); (await mk('W topmost', { frame: false })).setAlwaysOnTop(true, 'screen-saver'); (await mk('W all', { frame: false, focusable: false, skipTaskbar: true, hasShadow: false, roundedCorners: false })).setAlwaysOnTop(true, 'screen-saver');
  const np = spawn('notepad.exe'); await sleep(3000);
  const page = new BrowserWindow({ show: false, title: 'recorder' }); await page.loadFile(require('path').join(__dirname, 'p.html'));
  const list = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 } }); console.log('LIST', process.env.OFF || process.env.ON || 'default', JSON.stringify(list.map((s) => s.name)));
  for (const s of list.filter((x) => /^W |otepad/.test(x.name))) for (const big of [false, true]) {
    const r = await page.webContents.executeJavaScript(`(async () => { const t0 = performance.now(); try { const m = { chromeMediaSource: 'desktop', chromeMediaSourceId: ${JSON.stringify(s.id)}, maxFrameRate: 30, ${big ? 'minWidth: 1, minHeight: 1, maxWidth: 16384, maxHeight: 16384' : ''} }; const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: m } }); const q = st.getVideoTracks()[0].getSettings(); st.getTracks().forEach((x) => x.stop()); return 'ok ' + q.width + 'x' + q.height + ' ' + Math.round(performance.now() - t0) + 'ms'; } catch (e) { return e.name + ': ' + e.message + ' ' + Math.round(performance.now() - t0) + 'ms'; } })()`);
    console.log('TRY', s.name, big ? 'sized' : 'free', r); await sleep(200);
  }
  np.kill(); app.exit(0);
}); setTimeout(() => app.exit(1), 80000);
