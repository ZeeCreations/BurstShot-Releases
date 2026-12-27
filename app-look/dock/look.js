'use strict';
// Does the published BurstShot find Command Center and Command Center Dock by itself, as two apps, and what is on a picture
// of the dock? A blank test machine: no account, nobody's data. Everything it prints may be public.
//   node look.js <BurstShot.exe>      0.5.2 is the first one that records the dock
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process'); const { _electron } = require('playwright-core'); const [exe] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const IDS = ['command-center', 'command-center-dock'];
(async () => {
  const roam = path.join(process.env.APPDATA, 'Command Center Dock'); fs.mkdirSync(roam, { recursive: true }); fs.writeFileSync(path.join(roam, 'dock-settings.json'), JSON.stringify({ on: true, setupDone: true, v: 2 }));
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'dock-look-')); const dataDir = path.join(base, 'data'); const outDir = path.join(base, 'shots'); for (const d of [dataDir, outDir]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ outDir, hotkey: '', pauseKey: '', noteKey: '', openFolder: false, export: 'jpeg' }));
  fs.writeFileSync(path.join(dataDir, 'terms.json'), JSON.stringify({ version: 1000000, at: new Date().toISOString(), app: 'test' }));
  const env = { ...process.env, BURSTSHOT_DATA_DIR: dataDir, BURSTSHOT_NO_OPEN: '1' }; delete env.ELECTRON_RUN_AS_NODE; const app = await _electron.launch({ executablePath: exe, args: [], timeout: 180000, env }); const op = (n, a) => app.evaluate(async ({ app: x }, [k, v]) => x.burstshot.auto.ops()[k](v), [n, a]);
  for (let i = 0; i < 60 && !(await app.evaluate(({ app: a }) => !!a.burstshot && !!a.burstshot.auto && !!a.burstshot.auto.learning)); i++) await sleep(1000);
  const found = await app.evaluate(async ({ app: a }) => { const f = await a.burstshot.auto.test.find(); return { error: f.error, here: f.here.map((x) => ({ id: x.id, name: x.name, program: x.program, several: x.several.length, refused: x.refused })) }; }); console.log(`FOUND ${JSON.stringify(found)}`);
  for (const id of IDS) console.log(`${found.here.some((x) => x.id === id && x.program && !x.refused) ? 'PASS' : 'FAIL'} ${id} is found on this computer by itself`);
  await op('testWizard'); console.log(`ON ${JSON.stringify(await op('testTurnOn', { apps: IDS, folder: outDir })).slice(0, 300)}`); await op('testSet', { freeGb: 1 });
  for (const x of found.here.filter((y) => IDS.includes(y.id) && y.program)) { spawn(x.program, [], { detached: true, stdio: 'ignore' }).unref(); await sleep(25000); }
  const windows = await app.evaluate(async ({ app: a }) => { const l = await a.burstshot.auto.test.watch.look(0); return l.map((w) => ({ app: w.app, title: w.title.slice(0, 60), minimized: w.minimized, size: w.pixels, is: a.burstshot.auto.test.recorder.appOf(w) })); }); console.log(`WINDOWS ${JSON.stringify(windows)}`); await sleep(15000);
  const view = await op('test'); for (const id of IDS) { const x = view.apps.find((y) => y.id === id); console.log(`STATE ${id} ${JSON.stringify(x && x.state)}`); console.log(`${windows.some((w) => w.is === id) ? 'PASS' : 'FAIL'} a window of ${id} belongs to it and to no other`); }
  for (const id of IDS) await op('testStop', id).catch((e) => console.log(`stop ${id}: ${e.message}`)); await sleep(12000);
  const files = fs.readdirSync(outDir, { recursive: true }).map(String); console.log(`FILES ${JSON.stringify(files.slice(0, 80))}`);
  for (const name of ['Command Center', 'Command Center Dock']) { const l = files.filter((f) => f.split(path.sep).includes(name) && /\.(jpe?g|png)$/i.test(f) && !/sheet/i.test(f)).sort(); console.log(`${l.length ? 'PASS' : 'FAIL'} pictures of ${name}: ${l.length}`); if (!l.length) continue; const b = fs.readFileSync(path.join(outDir, l[l.length - 1])); const small = await app.evaluate(({ nativeImage }, s) => { const i = nativeImage.createFromBuffer(Buffer.from(s, 'base64')); return { size: i.getSize(), data: i.resize({ width: Math.min(1100, i.getSize().width) }).toJPEG(60).toString('base64') }; }, b.toString('base64')); console.log(`SIZE ${name} ${JSON.stringify(small.size)}`); for (let i = 0; i < small.data.length; i += 8000) console.log(`PICTURE ${name.replace(/ /g, '-')} ${small.data.slice(i, i + 8000)}`); }
  await Promise.race([app.close(), sleep(15000)]); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
