'use strict';
// Gives a real local model the test that BurstShot itself gives it: ten sample sheets, ten known faults. The question, the
// samples, the request and the scoring all come out of the published program; nothing of it is copied here.
//   node exam.js <folder of the unpacked program (resources/app)> <model> <part> <of>     part 1 of 5 = the first two sheets
// These machines are slow and have no graphics card. So the request itself goes out through node:http, which waits as long
// as it takes: fetch gives up after five minutes without an answer. NUM_CTX and THINK=off add those settings to the request.
const fs = require('fs'); const http = require('http'); const path = require('path'); const [root, name, part = '1', of = '1'] = process.argv.slice(2); const from = (f) => require(path.join(path.resolve(root), 'src', 'core', 'learning', f));
const model = from('model.js'); const floor = from('floor.js'); const prompt = from('prompt.js'); const { take } = from('finding.js'); const base = path.join(path.resolve(root), 'data', 'base'); const real = globalThis.fetch; let last = {};
globalThis.fetch = (url, o) => (!String(url).endsWith('/api/chat') ? real(url, o) : new Promise((ok, no) => {
  const b = JSON.parse(o.body); if (process.env.NUM_CTX) b.options.num_ctx = Number(process.env.NUM_CTX); if (process.env.THINK === 'off') b.think = false; const body = JSON.stringify(b);
  const q = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, (r) => { let t = ''; r.setEncoding('utf8'); r.on('data', (d) => { t += d; }); r.on('end', () => { try { const j = JSON.parse(t); last = { in: j.prompt_eval_count, out: j.eval_count, end: j.done_reason, thought: ((j.message || {}).thinking || '').length, load: Math.round((j.load_duration || 0) / 1e9), read: Math.round((j.prompt_eval_duration || 0) / 1e9), write: Math.round((j.eval_duration || 0) / 1e9) }; } catch { /* the program says so itself */ } ok({ ok: r.statusCode < 300, status: r.statusCode, text: async () => t }); }); }); q.on('error', no); q.end(body);
}));
(async () => {
  const server = { address: model.HERE }; const all = floor.samples(base); const mine = all.filter((_, i) => i % Number(of) === Number(part) - 1); const l = []; console.log(`${name}: looks at pictures: ${await model.sees(server, name)}`);
  for (const t of mine) {
    const at = Date.now(); last = {}; let text = ''; try { ({ text } = await model.askLocal(server, { model: name, system: prompt.system(base), data: prompt.data({ app: 'sample', version: '1.0', why: 'a test of the model', question: '', marks: [], shots: [{ shot: t.id, seconds: t.seconds, sheets: [{ times: t.times }] }], earlier: [] }), pictures: [fs.readFileSync(t.file).toString('base64')] })); } catch (e) { console.log(`${t.id} FAILED: ${e.message}`); }
    const g = take(text, { shots: { [t.id]: t.seconds } }); const s = floor.score([{ truth: t, answer: text }]); console.log(`${t.id} [${t.what}, ${t.where}, ${t.from}-${t.to} s] ${s.found ? 'FOUND' : 'missed'}, invented ${s.invented}, form ${s.formed ? 'right' : 'WRONG'}; ${Math.round((Date.now() - at) / 1000)} s ${JSON.stringify(last)}`); for (const f of g.findings) console.log(`    ${f.kind} ${f.where} ${f.shots.map((x) => x.time).join('/')} s, sure ${f.confidence}: ${f.seen}`); for (const x of g.refused) console.log(`    refused: ${x} :: ${text.slice(0, 200).replace(/\s+/g, ' ')}`); l.push({ truth: t, answer: text });
  }
  const s = floor.score(l); console.log(`SCORE ${name} part ${part} of ${of} ctx=${process.env.NUM_CTX || 'default'} think=${process.env.THINK || 'default'}: found ${s.found}, invented ${s.invented}, formed ${s.formed} of ${s.of}`);
})().catch((e) => { console.log(`SCORE ${name}: could not finish: ${e.message}`); process.exitCode = 1; });
