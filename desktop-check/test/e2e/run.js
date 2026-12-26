'use strict';
// End-to-end acceptance on the finished program (BURSTSHOT_APP_EXE) or the source tree. One launch, stops at the first
// failure, never restarts the program in a loop. It captures only the pattern program's own pictures; every frame is
// checked to be pattern before it is kept, and deleted when it is not.
// BURSTSHOT_CAPTURE=off: this session has no desktop (a Windows service). Then the capture checks are reported as
// SKIPPED, and starting a burst must fail in plain words without hanging.
const { agree } = require('./helpers/terms'); const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const { spawn, execFileSync } = require('child_process');
const { _electron } = require('playwright-core'); const { part, has, frames } = require('./helpers/files');
const { waitReady, screenWatch, screensOf, opening, launching, blame } = require('./helpers/machine');
const ROOT = path.join(__dirname, '..', '..'); const OUT = path.resolve(process.env.BURSTSHOT_E2E_OUT || path.join(ROOT, 'test-results', 'e2e'));
const engine = process.env.BURSTSHOT_ENGINE_DIR || path.join(ROOT, 'engine', process.platform); const ffprobe = path.join(engine, `ffprobe${process.platform === 'win32' ? '.exe' : ''}`);
const mac = process.platform === 'darwin'; const win32 = process.platform === 'win32'; const canCapture = process.env.BURSTSHOT_CAPTURE !== 'off';
const checks = []; const facts = {}; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(name, pass, evidence = '') { checks.push({ name, pass: !!pass, evidence }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${evidence !== '' ? ` :: ${typeof evidence === 'string' ? evidence : JSON.stringify(evidence)}` : ''}`); if (!pass) throw new Error(`stopped at the first failure: ${name}`); }
function skip(name, why) { checks.push({ name, skipped: why }); console.log(`SKIPPED ${name} :: ${why}`); }
const step = async (name, ms, fn) => { let t; try { return await Promise.race([fn(), new Promise((_r, no) => { t = setTimeout(() => no(new Error(`${name} took longer than ${ms / 1000} s`)), ms); })]); } finally { clearTimeout(t); } };

(async () => {
  let screens = null; // the size of the screens at the start: when it changes on the way, the machine is named
  fs.rmSync(OUT, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); fs.mkdirSync(OUT, { recursive: true });
  const dataDir = path.join(OUT, 'data'); const outDir = path.join(OUT, 'bursts'); const linux = process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : [];
  let asks = 0; const feed = http.createServer((_q, r) => { asks++; r.writeHead(404); r.end(); }); await new Promise((r) => feed.listen(0, '127.0.0.1', r));
  let pattern = null; let app = null; let failed = null;
  let patternUrl = '';
  const patternReady = () => new Promise((resolve, reject) => { let buf = ''; pattern.once('exit', (c) => reject(new Error(`the pattern program ended (${c})`))); pattern.stdout.on('data', (d) => { buf += d; const m = /PATTERN (\{.*"port":(\d+).*\})/.exec(buf); if (m) { patternUrl = `http://127.0.0.1:${m[2]}/`; resolve(); } }); });
  const patternDo = async (cmd) => { const o = await (await fetch(patternUrl + cmd, { signal: AbortSignal.timeout(20000) })).json(); if (o.error) throw new Error(`pattern ${cmd}: ${o.error}`); return o; };
  try {
    app = await launching(() => _electron.launch({ executablePath: process.env.BURSTSHOT_APP_EXE || undefined, args: [...(process.env.BURSTSHOT_APP_EXE ? [] : [ROOT]), ...linux, `--log-net-log=${path.join(OUT, 'net.json')}`], timeout: 180000,
      env: { ...process.env, BURSTSHOT_DATA_DIR: agree(dataDir), BURSTSHOT_NO_OPEN: '1', BURSTSHOT_UPDATE_FEED: `http://127.0.0.1:${feed.address().port}/` } }));
    const main = (fn, a) => step('an answer from BurstShot', 90000, () => app.evaluate(fn, a));
    await waitReady('BurstShot', () => main(({ app: a }) => !!a.burstshot), { alive: () => app.process().exitCode === null }); screens = await screenWatch(screensOf(() => app));

    // ---- quiet start, real name ----
    await sleep(1500);
    const quiet = await main(({ app: a, BrowserWindow }) => ({ windows: BrowserWindow.getAllWindows().length, tray: !!a.burstshot.tray, name: a.getName(), version: a.getVersion(), exe: process.execPath }));
    check('starts quietly in the tray or menu bar: no window, no loading screen', quiet.windows === 0 && quiet.tray, { windows: quiet.windows, tray: quiet.tray });
    check('its name is BurstShot', quiet.name === 'BurstShot', { name: quiet.name, version: quiet.version });
    if (process.env.BURSTSHOT_APP_EXE && process.platform !== 'linux') {
      const pid = app.process().pid; const list = win32 ? execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-Process | Where-Object { $_.Path -like '*BurstShot.exe' } | ForEach-Object { $_.ProcessName + ' | ' + $_.Description }`], { encoding: 'utf8' }) : execFileSync('ps', ['-axo', 'comm='], { encoding: 'utf8' }).split('\n').filter((l) => /BurstShot.*\.app\//.test(l)).map((l) => path.basename(l)).join('\n');
      const names = [...new Set(list.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))]; facts.processes = names;
      check('every process is called BurstShot in the task list, never Electron', names.length > 0 && names.every((n) => /^BurstShot/.test(n)) && !/electron/i.test(list), { pid, names });
    }

    // ---- the window ----
    const pageP = app.waitForEvent('window'); await main(({ app: a }) => { a.once('browser-window-created', (_e, w) => w.webContents.once('dom-ready', () => { a.sawLoading = w.webContents.executeJavaScript("!!document.getElementById('loading')"); })); a.burstshot.showWindow(); }); const ui = await pageP; await ui.waitForLoadState();
    const loading = await main(({ app: a }) => a.sawLoading); /* asked inside BurstShot as soon as the page is there: on a busy computer the screen is gone before this program can look */ if (await ui.evaluate(() => !!document.getElementById('loading'))) await ui.screenshot({ path: path.join(OUT, 'ui-loading.png') }).catch(() => {});
    await ui.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 8000 });
    check('the opening screen shows when the window is opened, then goes away', loading);
    check('window title', (await main(({ app: a }) => a.burstshot.win.getTitle())) === 'BurstShot');
    await ui.click('#rateBox .chips.wrap button:text-is("5")'); await ui.click('#lengths >> text=15 min'); await ui.waitForFunction(() => /4,500 shots/.test(document.getElementById('est').textContent));
    check('the size estimate is shown before starting', /5 shots per second = 300\/min · about 4,500 shots in 15 minutes · est\. \d/.test(await ui.textContent('#est')), await ui.textContent('#est'));
    await ui.click('#lengths >> text=Unlimited'); await ui.waitForFunction(() => /a minute/.test(document.getElementById('est').textContent)); facts.unlimitedEstimate = await ui.textContent('#est');
    await ui.click('#rateBox >> text=1 shot every…'); await ui.click('#rateBox .chips.wrap button:text-is("Custom")'); await ui.fill('#rateBox input[type=number]', '4'); await ui.press('#rateBox input[type=number]', 'Enter'); await ui.waitForFunction(() => /1 shot every 4 seconds = 15\/min/.test(document.getElementById('est').textContent));
    await ui.screenshot({ path: path.join(OUT, 'ui-burst.png') });
    await ui.click('nav >> text=Settings'); const sizes = await ui.isVisible('#sizeBox2 select'); /* 0.4.1 and before had buttons */ if (sizes) await ui.selectOption('#sizeBox2 select', 'low'); else await ui.click('#size >> text=1280 wide'); await ui.click('#export >> text=MP4 video'); await ui.screenshot({ path: path.join(OUT, 'ui-settings.png') });
    const kept = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
    check('choices are remembered on disk', kept.fps === 0.25 && kept.seconds === 0 && kept.size === (sizes ? 'low' : '1280') && kept.export === 'mp4', { fps: kept.fps, seconds: kept.seconds, size: kept.size, export: kept.export });
    check('nothing asked the update server before Update was pressed', asks === 0, { requests: asks });
    await ui.click('#update'); await ui.waitForFunction(() => document.getElementById('upState').textContent === 'Up to date'); check('Update checks when pressed and shows its state', asks === 1, await ui.textContent('#upDetail')); await ui.screenshot({ path: path.join(OUT, 'ui-update.png') });
    await ui.click('nav >> text=Help'); await ui.screenshot({ path: path.join(OUT, 'ui-help.png') }); await ui.click('nav >> text=Burst');
    const set = (p) => main(({ app: a }, v) => { a.burstshot.settings.set(v); }, p);
    const waitDone = () => main(async ({ app: a }) => { while (a.burstshot.state().recording || a.burstshot.state().starting) await new Promise((r) => setTimeout(r, 50)); const s = a.burstshot.state(); return { last: s.last, problem: s.problem }; });
    const run = (p = {}) => set({ outDir, quality: 80, fps: 2, seconds: 5, size: 'original', export: 'both', ...p }).then(() => main(({ app: a }) => { a.burstshot.start(); }));

    if (!canCapture) {
      const rec = await main(async ({ app: a }) => { // the window's picture is refused here, but the recorder itself starts, talks and ends as on a desktop
        const { WindowProcess } = process.getBuiltinModule('module').createRequire(`${a.getAppPath()}/x.js`)('./src/main/window-process'); const s = new WindowProcess({ sourceId: 'window:65552:0' }); let error = ''; const t0 = Date.now(); try { await s.open({ fps: 2, frames: 10, quality: 80 }); } catch (e) { error = e.message; }
        const pid = s.child.pid; const over = new Promise((r) => { s.child.once('exit', () => r(true)); setTimeout(() => r(false), 8000); }); await s.close(); return { error, own: pid !== process.pid, ended: await over, ms: Date.now() - t0 };
      });
      check('a window is recorded in a process of its own, which starts, answers and ends', rec.own && rec.ended && /window/i.test(rec.error) && !/recorder/.test(rec.error), rec);
      await run(); const r = await step('a burst without a desktop', 40000, waitDone);
      check('without a desktop a burst fails in plain words, does not hang and leaves no folder', r.problem && r.problem.text && (!fs.existsSync(outDir) || fs.readdirSync(outDir).length === 0), r.problem && r.problem.text);
      for (const n of ['full screen capture', 'BurstShot absent from its own frames', 'area capture', 'window capture', 'unlimited mode stopped early']) skip(n, 'this runner is a Windows service with no desktop, so Windows refuses screen capture here; the desktop check in BurstShot-Releases runs it');
    } else {
      // ---- the pictures ----
      const penv = { ...process.env }; delete penv.ELECTRON_RUN_AS_NODE;
      pattern = spawn(require('electron'), [path.join(__dirname, 'pattern', 'main.js'), ...linux], { stdio: ['ignore', 'pipe', 'ignore'], env: penv }); await opening('the pattern program', patternReady);
      const cover = await patternDo('cover'); facts.display = cover; await sleep(800);
      /** Share of pattern pixels and of the marker colour, leaving out the time label. */
      const look = (files, o = {}) => main(({ nativeImage }, { files: fl, o: opt }) => fl.map((f) => { const im = nativeImage.createFromPath(f); const { width: w, height: h } = im.getSize(); const b = im.toBitmap(); const P = [[0, 150, 136], [20, 40, 96], [242, 242, 242], [106, 143, 42]]; let n = 0; let ok = 0; let mark = 0; const px = Math.max(1, Math.floor(Math.sqrt((w * h) / 60000)));
        for (let y = 0; y < h; y += px) for (let x = 0; x < w; x += px) { if (y > h * 0.9 - 40 && x < w * 0.3 + 80) continue; const i = (y * w + x) * 4; const [B, G, R] = [b[i], b[i + 1], b[i + 2]]; n++; if (R > 190 && G < 90 && B > 190) mark++; if (P.some((p) => Math.abs(p[0] - R) < (opt.tol || 45) && Math.abs(p[1] - G) < (opt.tol || 45) && Math.abs(p[2] - B) < (opt.tol || 45))) ok++; }
        return { w, h, pattern: ok / n, marker: mark / n }; }), { files, o });
      /** Every frame must be pattern (and marker, for the control); anything else is deleted at once. */
      const verify = async (d, { marker = false } = {}) => { const l = await look(frames(d)); const min = Math.min(...l.map((x) => x.pattern + (marker ? x.marker : 0))); if (min < 0.93) { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); check('the frames show only the test pattern', false, { least: +min.toFixed(3), size: `${l[0].w}x${l[0].h}`, note: 'frames deleted' }); } return { least: min, marker: Math.max(...l.map((x) => x.marker)), w: l[0].w, h: l[0].h }; };
      const probe = (d) => { const o = JSON.parse(execFileSync(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', part(d, 'burst.mp4')], { encoding: 'utf8' })); const [a, b] = o.streams[0].r_frame_rate.split('/').map(Number); return { codec: o.streams[0].codec_name, pix_fmt: o.streams[0].pix_fmt, fps: a / b, seconds: Number(o.format.duration), width: o.streams[0].width, height: o.streams[0].height, streams: o.streams.length }; };
      const keep = (d, name) => { fs.cpSync(d, path.join(OUT, 'samples', name), { recursive: true }); return fs.readdirSync(d).map((f) => `${f} (${fs.statSync(path.join(d, f)).size})`); };
      const paint = 'html, body, main, header, #pill, fieldset, #loading { background: #ff00ff !important; }';
      await main(({ app: a }, css) => { const w = a.burstshot.win; w.setAlwaysOnTop(true, 'screen-saver'); w.webContents.insertCSS(css); a.on('browser-window-created', (_e, x) => x.webContents.on('dom-ready', () => x.webContents.insertCSS(css))); }, paint);

      // ---- full screen, started from the big button, with the app painted in a marker colour ----
      await set({ outDir, quality: 80, fps: 2, seconds: 5, size: 'original', export: 'both', area: { mode: 'screen', display: cover.id } }); await main(({ app: a }) => a.burstshot.showWindow({ loading: false })); await ui.waitForTimeout(400);
      const firstFrame = () => main(async ({ app: a }) => { for (let i = 0; i < 160 && !(a.burstshot.state().stats && a.burstshot.state().stats.frames); i++) await new Promise((r) => setTimeout(r, 50)); });
      await ui.click('#go'); const pressed = Date.now(); await firstFrame(); facts.firstFrameMs = Date.now() - pressed; await sleep(900); const during = await main(({ app: a }) => ({ rec: a.burstshot.state().recording, win: a.burstshot.win.isVisible(), pill: !!a.burstshot.pill && a.burstshot.pill.isVisible(), stats: a.burstshot.state().stats, menu: a.burstshot.trayMenu().items[0].label }));
      const full = await step('full screen burst', 60000, waitDone); if (full.problem) check('full screen burst', false, full.problem.text);
      const fd = full.last.dir; const fv = await verify(fd); facts.fullScreen = fv;
      check('full screen: 10 frames of the whole screen at its own resolution', frames(fd).length === 10 && Math.abs(fv.w - cover.display.width * cover.scale) <= 2, { frames: frames(fd).length, size: `${fv.w}x${fv.h}`, screen: `${cover.display.width}x${cover.display.height} at ${cover.scale}`, patternPixels: +fv.least.toFixed(4) });
      check('live numbers while recording, and the menu says Stop', during.rec && during.stats.frames > 0 && during.stats.bytesSoFar > 0 && during.menu === 'Stop and save', { firstFrameMs: facts.firstFrameMs, frames: during.stats.frames, elapsed: +during.stats.elapsed.toFixed(1), bytes: during.stats.bytesSoFar, pill: during.pill });
      check('BurstShot is absent from its own frames (window and pill painted magenta, no magenta found)', fv.marker < 0.0005, { magentaPixels: fv.marker, pillShown: during.pill, windowShown: during.win });
      const mp = probe(fd); check('burst.mp4 lasts 5 seconds in real time: H.264, yuv420p, no sound', Math.abs(mp.seconds - 5) <= 0.201 && mp.codec === 'h264' && mp.pix_fmt === 'yuv420p' && mp.streams === 1, mp);
      check('frames, MP4, contact sheet and burst.txt are in one folder, and every name starts with the stamp of the folder', has(fd, 'burst.mp4', 'burst.txt', 'index.json', 'contact-sheet-01.jpg', 'frame-000001.jpg', 'frame-000010.jpg') && fs.readdirSync(fd).every((f) => f.startsWith(`${path.basename(fd)}_`)), keep(fd, 'full-screen')); facts.burstTxt = fs.readFileSync(part(fd, 'burst.txt'), 'utf8').replace(os.hostname(), '<machine>');
      check('burst.txt names the one screen that was captured', /Capture area: +Screen \d/.test(facts.burstTxt), facts.burstTxt.match(/Capture area:.*/)[0]);
      const moved = await main(({ nativeImage }, [x, y]) => Buffer.compare(nativeImage.createFromPath(x).toBitmap(), nativeImage.createFromPath(y).toBitmap()) !== 0, [frames(fd)[0], frames(fd)[4]]); check('frames show the screen changing', moved);
      await ui.waitForFunction(() => !document.getElementById('last').hidden); await ui.click('[data-copy=mp4]'); check('the copy button puts the MP4 path on the clipboard', (await main(({ clipboard }) => clipboard.readText())) === part(fd, 'burst.mp4'));
      await main(({ clipboard }) => clipboard.clear());

      // ---- control: the same check does find the window when it is left in the picture ----
      const shown = async (protect) => { await run({ fps: 5, seconds: 5 }); await firstFrame(); await main(({ app: a }, p) => { const w = a.burstshot.win; w.setContentProtection(p); w.setPosition(200, 60); if (process.platform === 'linux') w.show(); else w.showInactive(); w.setAlwaysOnTop(false); w.setAlwaysOnTop(true, 'screen-saver', 1); w.moveTop(); }, protect); await sleep(1000);
        facts[`shown${protect}`] = await main(({ app: a }) => { const w = a.burstshot.win; return { visible: w.isVisible(), bounds: w.getBounds(), onTop: w.isAlwaysOnTop() }; });
        if (mac) { const shot = path.join(OUT, 'own-check.png'); try { execFileSync('/usr/sbin/screencapture', ['-x', '-m', shot]); facts[`shown${protect}`].systemPicture = (await look([shot]))[0]; } catch (e) { facts[`shown${protect}`].systemPicture = e.message; } fs.rmSync(shot, { force: true }); }
        const r = await step('control burst', 60000, waitDone); const v = await look(frames(r.last.dir)); fs.rmSync(r.last.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); return Math.max(...v.map((x) => x.marker)); };
      const loud = await shown(false);
      if (mac) { const seen = facts.shownfalse.systemPicture.marker; check('control: a BurstShot window left on screen is in the system\'s own screenshot, and still not in the burst', seen > 0.02 && loud < 0.0005, { systemScreenshotMagenta: seen, burstMagenta: loud, visible: facts.shownfalse.visible }); }
      else check('control: an unprotected BurstShot window left on screen is found by that check', loud > 0.02, { magentaPixels: loud });
      const prot = await shown(true); facts.protectedWindowVisible = prot; if (win32) check('Windows leaves protected BurstShot windows out of the picture', prot < 0.0005, { magentaPixels: prot }); else console.log(`FACT protected window left on screen: ${(prot * 100).toFixed(2)} % magenta (${prot < 0.0005 ? 'excluded by the system' : 'NOT excluded by the system, so BurstShot hides its windows here'})`); // it hides them everywhere; this is the second safeguard

      // ---- an area ----
      const rect = { x: 160, y: 160, width: 320, height: 240 }; await run({ area: { mode: 'region', region: { display: cover.id, rect } }, size: 1280 }); const reg = await step('area burst', 60000, waitDone); if (reg.problem) check('area burst', false, reg.problem.text); const rv = await verify(reg.last.dir);
      const want = Math.min(1280, rect.width * cover.scale); check('area: only the dragged part, at the right size', Math.abs(rv.w - want) <= 2 && Math.abs(rv.h - want * 0.75) <= 2 && rv.marker < 0.0005, { size: `${rv.w}x${rv.h}`, wanted: `${want}x${want * 0.75}`, files: keep(reg.last.dir, 'area').length });
      check('burst.txt says the area is fixed at the start', /fixed at the start/.test(fs.readFileSync(part(reg.last.dir, 'burst.txt'), 'utf8')) && /Capture area: +Area /.test(fs.readFileSync(part(reg.last.dir, 'burst.txt'), 'utf8')));

      // ---- one window: moved while recording, unlimited, stopped with one click on the tray ----
      await patternDo('uncover'); await patternDo('window'); const listed = () => main(async ({ app: a }) => { const own = a.burstshot.ownSources(); const l = await a.burstshot.areas.windows(own); return { list: l.map((x) => ({ id: x.id, name: x.name })), own: l.filter((x) => own.includes(x.id)).map((x) => x.name) }; });
      let now = null; for (let i = 0; i < 40; i++) { now = await listed(); if (now.list.some((x) => x.name === 'Pattern window')) break; await sleep(500); } const src = now.list.find((x) => x.name === 'Pattern window'); check('the window list offers the open window and never BurstShot itself', !!src && !now.own.length, { offered: !!src, windows: now.list.length, ownWindowsListed: now.own }); // by id: another program may well have BurstShot in its title
      await run({ fps: 1, seconds: 0, area: { mode: 'window', window: { id: src.id, name: src.name } } }); await firstFrame(); /* a busy computer needs seconds for that */ await sleep(6000); await patternDo('move'); await sleep(14000); await main(({ app: a }) => { a.burstshot.tray.emit('click'); }); const one = await step('window burst', 30000, waitDone); if (one.problem) check('window burst', false, one.problem.text); const wv = await verify(one.last.dir); const wp = probe(one.last.dir);
      check('one window, Unlimited, stopped early with one click: right length, only that window, even after it moved', one.last.frames >= 18 && Math.abs(one.last.frames - one.last.seconds) <= 1.5 && Math.abs(wp.seconds - one.last.seconds) <= 0.21 && wv.marker < 0.0005, { frames: one.last.frames, recorded: +one.last.seconds.toFixed(2), mp4: wp.seconds, size: `${wv.w}x${wv.h}`, files: keep(one.last.dir, 'window-unlimited').length });
      if (/^0\.[123]\./.test(quiet.version)) skip('a recorder that is ended from outside starts again', 'BurstShot does this from version 0.4.0 on');
      else if (win32 || process.env.BURSTSHOT_WINDOW_PROCESS === '1') { // on Windows a window is recorded in a process of its own, because Windows can end it when the window closes
        const end = () => main(({ app: a }) => { const c = a.burstshot.burst.source.child; c.kill('SIGKILL'); return { recorder: c.pid, app: process.pid }; }); const has6 = (l) => frames(l.dir).length === l.frames && has(l.dir, 'contact-sheet-01.jpg', 'burst.mp4', 'burst.txt');
        await run({ fps: 2, seconds: 10 }); await firstFrame(); await sleep(3000); const pid = await end(); const on = await step('burst whose recorder was ended once', 40000, waitDone);
        check('when the recorder of an open window is ended from outside, the shot goes on by itself to its full length, and says which pictures are missing', pid.recorder !== pid.app && on.last.frames >= 12 && on.last.seconds > 9.5 && has6(on.last) && has(on.last.dir, 'contact-sheet-02.jpg') && /went on by itself/.test(on.last.notes.join(' ')), { frames: on.last.frames, seconds: on.last.seconds, notes: on.last.notes });
        await run({ fps: 2, seconds: 60 }); await firstFrame(); await sleep(3000); let last = null; for (let i = 0; i < 40; i++) { const live = await main(({ app: a }) => { const b = a.burstshot.burst; const c = b && b.source && b.source.child; return c && b.source.running && !b.why ? c.pid : null; }).catch(() => null); if (live && live !== last) { last = live; await sleep(500); await end().catch(() => {}); } await sleep(300); }
        const cut = await step('burst whose recorder was ended again and again', 40000, waitDone);
        check('when it is ended again and again, the shot ends whole after three new starts: frames, contact sheet, MP4 and the reason', cut.last.seconds < 50 && cut.last.frames >= 6 && has6(cut.last) && /stopped the recording of this window/.test(cut.last.notes.join(' ')) && !/contact sheet could not/.test(cut.last.notes.join(' ')), { frames: cut.last.frames, seconds: cut.last.seconds, notes: cut.last.notes });
      }
      await run({ fps: 2, seconds: 60 }); await firstFrame(); await sleep(3500); await patternDo('close'); const gone = await step('burst whose window closes', 30000, waitDone);
      check('the window closes during a burst: it ends by itself, keeps the frames and says why', gone.last.seconds < 30 && gone.last.frames >= 3 && /closed/.test(gone.last.notes.join(' ')), { frames: gone.last.frames, reason: gone.last.reason, notes: gone.last.notes });
      await verify(gone.last.dir);
      if (!mac) { const t = await patternDo('takeKey'); const h = await ui.evaluate(async () => { await window.burst.set({ hotkey: 'CommandOrControl+Alt+F10' }); return (await window.burst.state()).hotkey; }); if (t.ok) check('a shortcut another program holds is refused in plain words', !h.ok && /already uses/.test(h.text), h.text); }
    }
    const free = await ui.evaluate(async () => { await window.burst.set({ hotkey: 'CommandOrControl+Alt+F11' }); return (await window.burst.state()).hotkey; }); if (canCapture) check('a free shortcut is accepted', free.ok, free); else skip('a free shortcut is accepted', `needs a desktop; a Windows service is refused (${free.ok ? 'on' : 'refused'} here)`);
    if (screens) await screens.check();
  } catch (e) { failed = e.message; if (!checks.some((c) => c.pass === false)) { checks.push({ name: 'the run finished', pass: false, evidence: e.message }); console.log(`FAIL ${e.stack}`); } await blame(e, screens); }
  if (pattern) pattern.kill();
  let code = null; if (app) { const p = app.process(); const gone = new Promise((r) => p.once('exit', r)); app.evaluate(({ app: a }) => { a.quit(); }).catch(() => {}); code = await Promise.race([gone, sleep(20000).then(() => 'still running')]); if (code === 'still running') p.kill('SIGKILL'); if (!failed) { try { check('quits cleanly', code === 0, { code }); } catch (e) { failed = e.message; } } }
  if (!failed) { // the browser engine's own record of every address it asked for, from start to quit
    try { const hosts = [...new Set((fs.readFileSync(path.join(OUT, 'net.json'), 'utf8').match(/https?:\/\/[^\s"\/\\]+/g) || []).map((u) => u.replace(/^https?:\/\//, '')).filter((h) => !/^127\.0\.0\.1(?![\w.])/.test(h)))]; check('nothing was asked of any outside address in the whole run', hosts.length === 0, hosts); } catch (e) { failed = e.message; }
  }
  fs.rmSync(path.join(OUT, 'net.json'), { force: true }); feed.close();
  const sum = { when: new Date().toISOString(), platform: `${process.platform} ${os.release()}`, packaged: !!process.env.BURSTSHOT_APP_EXE, launches: 1, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => c.pass === false).length, skipped: checks.filter((c) => c.skipped).length, checks, facts };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(sum, null, 2)); console.log(`\nend to end: ${sum.passed} passed, ${sum.failed} failed, ${sum.skipped} skipped, 1 launch`);
  fs.rmSync(path.join(OUT, 'bursts'), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); process.exit(sum.failed ? 1 : 0);
})();
