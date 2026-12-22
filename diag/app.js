'use strict';
// Temporary experiment: the public program records different windows, repeatedly.
const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs'); const os = require('os'); const req = require('module').createRequire(path.join(__dirname, '..', 'desktop-check', 'x.js')); const { _electron } = req('playwright-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const W = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-'));
(async () => {
  const pat = spawn(req('electron'), [path.join(__dirname, '..', 'desktop-check/test/e2e/pattern/main.js')], { stdio: ['ignore', 'pipe', 'ignore'] }); const url = await new Promise((r) => pat.stdout.on('data', (d) => { const m = /"port":(\d+)/.exec(d); if (m) r(`http://127.0.0.1:${m[1]}/`); })); const say = async (c) => (await fetch(url + c)).json();
  const np = spawn('notepad.exe'); await say('window'); await sleep(2000);
  const app = await _electron.launch({ executablePath: process.env.EXE, env: { ...process.env, BURSTSHOT_DATA_DIR: path.join(W, 'd'), BURSTSHOT_NO_OPEN: '1' } }); app.process().stderr.on('data', (d) => { for (const l of String(d).split('\n')) if (/captur|wgc|video|dxgi|d3d/i.test(l)) console.log('ERR', l.trim().slice(0, 260)); });
  const ev = (f, a) => app.evaluate(f, a); while (!(await ev(({ app: a }) => !!a.burstshot))) await sleep(100);
  const go = async (label, area) => { const r = await ev(async ({ app: a }, o) => { const b = a.burstshot; if (o.area === 'pat' || o.area === 'note') { const l = await b.areas.windows(b.ownSources()); const s = l.find((x) => (o.area === 'pat' ? /^Pattern window/ : /otepad/).test(x.name)); o.set.area = { mode: 'window', window: { id: s.id, name: s.name } }; } else o.set.area = { mode: 'screen', display: 'cursor' };
      b.settings.set(o.set); await Promise.race([b.start(), new Promise((r2) => setTimeout(r2, 25000))]); const s = b.state(); return { problem: s.problem && s.problem.text, frames: s.last && s.last.frames, id: o.set.area.window && o.set.area.window.id }; }, { area, set: { outDir: path.join(W, 'o'), fps: 2, seconds: 1, size: 'original', export: 'both' } }); console.log('APP', label, JSON.stringify(r)); };
  await go('pattern first', 'pat'); await go('pattern again', 'pat'); await go('notepad', 'note'); await go('notepad again', 'note'); await go('screen', 'screen'); await go('pattern after screen', 'pat'); await go('notepad after screen', 'note'); await go('screen', 'screen');
  await ev(({ app: a }) => { a.burstshot.showWindow({ loading: false }); }); await sleep(800); await go('pattern with app window open', 'pat'); await go('notepad with app window open', 'note');
  await say('cover'); await sleep(800); await go('screen covered', 'screen'); await say('uncover'); await say('close'); await say('window'); await sleep(600); await go('new pattern window after cover', 'pat'); await sleep(1500); await go('same, later', 'pat');
  await app.close(); np.kill(); pat.kill(); process.exit(0);
})().catch((e) => { console.log('APP crashed', e.message); process.exit(1); }); setTimeout(() => process.exit(1), 240000);
