'use strict';
// Stands in for the system's sound in tests: a tone, made here, loud for the first quarter of every second of the computer's
// clock, so a recording of it shows how well sound and pictures stay together. --list, or --rate N with --app or --device. It is SIMULATED.
const args = process.argv.slice(2); const val = (k) => { const i = args.indexOf(k); return i < 0 ? '' : args[i + 1]; };
if (args.includes('--list')) { process.stdout.write(JSON.stringify({ system: true, perApp: true, outputs: [{ id: 'simulated-out', label: 'Simulated speakers', default: true }], apps: [{ app: 'Sample Player', label: 'Sample Player' }] })); process.exit(0); }
const rate = Number(val('--rate')) || 48000; const hz = val('--app') ? 660 : 440; let at = 0; const wall = Date.now(); const t0 = process.hrtime.bigint(); process.stdin.resume(); process.stdin.on('end', () => process.exit(0));
process.stderr.write(`${JSON.stringify({ state: 'on', label: val('--app') || 'Simulated speakers' })}\n`);
setInterval(() => { const want = Math.floor((Number(process.hrtime.bigint() - t0) / 1e9) * rate); const n = want - at; if (n <= 0) return; const b = new Float32Array(n * 2); for (let i = 0; i < n; i++) b[i * 2] = b[i * 2 + 1] = ((wall + ((at + i) * 1000) / rate) % 1000 < 250 ? 0.3 : 0.01) * Math.sin((2 * Math.PI * hz * (at + i)) / rate); at = want; process.stdout.write(Buffer.from(b.buffer)); }, 10);
