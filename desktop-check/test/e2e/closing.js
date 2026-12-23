'use strict';
// Does the program live on when a window that it records is resized or closed? Many short recordings of three sample windows; in each,
// one window changes its size and one closes. usage: node test/e2e/closing.js [rounds]
const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process'); const { _electron } = require('playwright-core');
const OUT = path.join(__dirname, '..', '..', 'test-results', 'closing'); const rounds = Number(process.argv[2] || 25); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (name, ms, fn) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`${name}: not after ${ms / 1000} s`); await sleep(150); } };
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); const data = path.join(OUT, 'data'); const outDir = path.join(OUT, 'bursts'); for (const d of [data, outDir]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ fps: 5, seconds: 30, size: '1280', quality: 71, export: 'jpeg', outDir, openFolder: false, area: { mode: 'screen', display: 'cursor' } }));
  let app; let pattern; let url = ''; let died = 0; let done = 0; const sample = async (c) => { const o = await (await fetch(url + c, { signal: AbortSignal.timeout(20000) })).json(); if (o.error) throw new Error(`sample ${c}: ${o.error}`); };
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; env.PATTERN_LIFE_MS = '1000000'; pattern = spawn(require('electron'), [path.join(__dirname, 'pattern', 'main.js')], { stdio: ['ignore', 'pipe', 'ignore'], env }); await new Promise((ok) => { let b = ''; pattern.stdout.on('data', (d) => { b += d; const m = /PATTERN (\{.*"port":(\d+).*\})/.exec(b); if (m) { url = `http://127.0.0.1:${m[2]}/`; ok(); } }); });
  let ui; const op = (n, a) => ui.evaluate(([x, y]) => window.burst[x](y), [n, a]); let id;
  const launch = async () => { app = await _electron.launch({ executablePath: process.env.BURSTSHOT_APP_EXE, timeout: 60000, env: { ...process.env, BURSTSHOT_DATA_DIR: data, BURSTSHOT_NO_OPEN: '1' } }); const p = app.waitForEvent('window'); await until('start', 20000, () => app.evaluate(({ app: a }) => !!a.burstshot)); await app.evaluate(({ app: a }) => { a.burstshot.showWindow({ loading: false }); }); ui = await p; await ui.waitForFunction(() => window.burst && !document.getElementById('loading')); };
  const cap = { fps: 2, seconds: 5, size: 'original', quality: 85, export: 'both', sub: '', destinationId: null, restore: false, waitMinutes: 0 }; const rule = (t) => ({ kind: 'rule', app: '', title: t, regex: false, all: false });
  await launch(); id = (await op('profileSave', { name: 'Closing', favorite: false, hotkey: '', stagger: 0, destinationId: null, autoSend: false, targets: [{ ...cap, match: rule('Sample red') }, { ...cap, match: rule('Sample green'), fps: 1 }, { ...cap, match: rule('Sample blue'), fps: 5, seconds: 60 }] })).id;
  for (let i = 1; i <= rounds; i++) {
    let step = 'open';
    try {
      for (const n of ['red', 'green', 'blue']) await sample(`open/${n}`); await sleep(500); step = 'start'; const r = await op('profileStart', { id }); if (r.error || r.warning) throw new Error(r.error || r.warning);
      const legs = () => app.evaluate(({ app: a }) => a.burstshot.state().auto.runs.flatMap((x) => x.legs.map((l) => l.state))); await until('recording', 15000, async () => (await legs()).filter((s) => s === 'capturing').length === 3); await sleep(700); step = 'size'; await sample('size/red'); await sleep(700); step = 'shut blue'; await sample('shut/blue'); await until('the end', 30000, async () => !(await legs()).length); step = 'shut the others'; for (const n of ['red', 'green']) await sample(`shut/${n}`); done++;
    } catch (e) { died++; console.log(`round ${i}, ${new Date().toISOString()}, at "${step}": ${e.message.split('\n')[0]}`); for (const n of ['red', 'green', 'blue']) await sample(`shut/${n}`).catch(() => {}); try { await app.close(); } catch { /* gone */ } await sleep(1500); await launch(); }
  }
  const shots = []; const walk = (d) => { const l = fs.readdirSync(d, { withFileTypes: true }); if (l.some((f) => /frame-\d+\.jpg$/.test(f.name))) shots.push(l.map((f) => f.name)); for (const f of l) if (f.isDirectory()) walk(path.join(d, f.name)); }; walk(outDir);
  const whole = shots.filter((l) => ['contact-sheet-01.jpg', 'burst.mp4', 'burst.txt'].every((n) => l.some((f) => f.endsWith(n)))).length; const recorders = fs.existsSync('C:\\dumps') ? fs.readdirSync('C:\\dumps').length : 0; if (whole !== shots.length || shots.length < rounds * 3) died++;
  console.log(`${whole} of ${shots.length} shots have their frames, contact sheet, MP4 and text; Windows ended a process of BurstShot ${recorders >= 90 ? 'at least ' : ''}${recorders} times`);
  await app.close(); pattern.kill(); console.log(`${died ? 'FAIL' : 'PASS'} the program lives on when a recorded window closes: ${done} of ${rounds} rounds, ${died} ended badly`); process.exit(died ? 1 : 0);
})().catch((e) => { console.error('FAIL', e); process.exit(2); });
