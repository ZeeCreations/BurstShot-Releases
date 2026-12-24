'use strict';
// Kills BurstShot and starts it again at once, several times: does the second start hold?
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process'); const EXE = process.env.BURSTSHOT_APP_EXE; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const data = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'bst-restart-')); const env = { ...process.env, BURSTSHOT_DATA_DIR: data, BURSTSHOT_NO_OPEN: '1' }; const start = () => { const t = Date.now(); const p = spawn(EXE, [], { env, stdio: 'ignore' }); p.over = new Promise((r) => p.once('exit', (c, s) => r({ code: c, signal: s, ms: Date.now() - t }))); return p; };
  let p = start(); await sleep(6000); const lock = () => { try { fs.closeSync(fs.openSync(path.join(data, 'lockfile'), 'r+')); return 'free'; } catch (e) { return e.code; } }; console.log('files', fs.readdirSync(data).join(' ')); let refused = 0;
  for (let i = 1; i <= 15; i++) { const t = Date.now(); p.kill('SIGKILL'); await p.over; const atOnce = lock(); p = start(); let tries = 1; for (;;) { const e = await Promise.race([p.over, sleep(5000).then(() => null)]); if (!e) break; refused++; console.log(`  start ${tries} ended`, e, 'lock', lock()); p = start(); if (++tries > 8) break; } console.log(`restart ${i}: ${tries} starts, lock right after the kill: ${atOnce}, ${Date.now() - t} ms`); }
  p.kill('SIGKILL'); await p.over; console.log(`refused ${refused}`); process.exit(0);
})();
