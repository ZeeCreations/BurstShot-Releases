'use strict';
// Does macOS give the list of windows right now? Asked by BurstShot and by the test itself, because macOS judges the two apart. It only
// prints what it hears. waitMs: how long it goes on asking when the answer is no, to see whether and when that ends.
const { spawn } = require('child_process'); const path = require('path'); const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
function itself(exe) { return new Promise((ok) => { let t = ''; const p = spawn(path.join(path.dirname(exe), '..', 'Resources', 'engine', 'BurstShot Windows'), [], { stdio: ['pipe', 'pipe', 'ignore'] }); const end = (x) => { clearTimeout(late); p.kill(); ok(x); }; const late = setTimeout(() => end('no answer'), 12000); p.once('error', (e) => end(e.message)); p.stdin.on('error', () => {}); p.stdout.on('data', (d) => { t += d; if (!t.includes('\n')) return; try { const r = JSON.parse(t.split('\n')[0]); end(r.error || `${r.windows.length} windows`); } catch (e) { end(e.message); } }); p.stdin.write('\n'); }); }
async function macList(main, label, waitMs = 0) {
  if (process.platform !== 'darwin' || !process.env.BURSTSHOT_APP_EXE) return; const t0 = Date.now();
  const look = () => main(({ app: a, systemPreferences: s }) => a.burstshot.auto.watch.look(0).then((l) => `${l.length} windows`, (e) => e.message).then((r) => `${r}, permission: ${s.getMediaAccessStatus('screen')}`)).catch((e) => e.message);
  for (let last = ''; ;) { const [app, own] = [await look(), await itself(process.env.BURSTSHOT_APP_EXE)]; const now = `BurstShot: ${app}; the test: ${own}`; if (now !== last) console.log(`[windows] ${label}, after ${Math.round((Date.now() - t0) / 1000)} s. ${now}`); last = now; if (!/declined/i.test(app) || Date.now() - t0 >= waitMs) return; await sleep(2000); }
}
module.exports = { macList };
