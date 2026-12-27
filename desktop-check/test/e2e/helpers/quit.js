'use strict';
// Quits BurstShot like a person does and waits up to 20 seconds. When it is still there after 5, the log says why: the end of
// BurstShot's own log and, on a Mac, what each of its threads waits for. BurstShot's own guard (src/main/end-for.js) ends it
// after 18, so that has to be read before.
const fs = require('fs'); const path = require('path'); const { execFile } = require('child_process');
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const threads = (pid) => new Promise((r) => { if (process.platform !== 'darwin') { r('only a Mac can say what the threads wait for'); return; } execFile('/usr/bin/sample', [String(pid), '1', '-mayDie'], { encoding: 'utf8', timeout: 10000, maxBuffer: 5e7 }, (e, out, err) => r(out || err || String(e))); });
/** → the code it ended with, null when a signal ended it, 'still running' (then it is ended here), or the error that the log has from closing. */
async function quit(app, { dataDir, out } = {}) {
  const p = app.process(); const t0 = Date.now(); let left = false; const gone = new Promise((r) => { p.once('exit', (code) => { left = true; r(code); }); }); app.evaluate(({ app: a }) => { a.quit(); }).catch(() => {});
  const look = (async () => {
    await Promise.race([gone, sleep(5000)]); if (left) return; console.log('--- it is still there 5 seconds after quitting');
    const text = await threads(p.pid); if (out) try { fs.writeFileSync(path.join(out, 'stuck-quit.txt'), text); } catch { /* the log has it too */ }
    console.log(`--- what it waits for\n${text.split('\n').slice(0, 160).join('\n')}`); try { console.log(`--- app log\n${fs.readFileSync(path.join(dataDir, 'burstshot.log'), 'utf8').split('\n').slice(-20).join('\n')}`); } catch { /* none */ }
  })();
  const code = await Promise.race([gone, sleep(20000).then(() => 'still running')]); if (code === 'still running') p.kill('SIGKILL'); await look; const ms = Date.now() - t0; if (ms > 3000) console.log(`--- quitting took ${ms} ms, code ${code}`);
  let log = ''; try { log = fs.readFileSync(path.join(dataDir, 'burstshot.log'), 'utf8'); } catch { /* none */ } const bad = /error while closing: .*/.exec(log); return bad ? log.slice(bad.index).split('\n').slice(0, 4).join(' | ') : code;
}
module.exports = { quit };
