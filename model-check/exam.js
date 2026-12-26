'use strict';
// Gives a real local model the test that BurstShot itself gives it: ten sample sheets, ten known faults. The question, the
// samples, the request and the scoring all come out of the published program; nothing of it is copied here.
//   node exam.js <folder of the unpacked program (resources/app)> <model>
// NUM_CTX and THINK=off add those two settings to the request, to see what they change.
const path = require('path'); const [root, name] = process.argv.slice(2); const from = (f) => require(path.join(path.resolve(root), 'src', 'core', 'learning', f));
const model = from('model.js'); const floor = from('floor.js'); const { take } = from('finding.js'); const base = path.join(path.resolve(root), 'data', 'base'); const truth = require(path.join(base, 'learning', 'samples', 'samples.json'));
const real = globalThis.fetch; globalThis.fetch = async (url, o) => { if (String(url).endsWith('/api/chat')) { const b = JSON.parse(o.body); if (process.env.NUM_CTX) b.options.num_ctx = Number(process.env.NUM_CTX); if (process.env.THINK === 'off') b.think = false; o = { ...o, body: JSON.stringify(b) }; } const r = await real(url, o); if (String(url).endsWith('/api/chat') && r.ok) { const j = await r.clone().json(); last = { in: j.prompt_eval_count, out: j.eval_count, end: j.done_reason, thought: ((j.message || {}).thinking || '').length }; } return r; }; let last = {};
(async () => {
  const server = { address: model.HERE }; console.log(`${name}: looks at pictures: ${await model.sees(server, name)}`); let i = 0;
  const score = await floor.test({ base, on: () => {}, ask: async (o) => {
    const t = truth[i++]; const at = Date.now(); last = {}; let r; try { r = await model.askLocal(server, { model: name, system: o.system, data: o.data, pictures: o.files.map((f) => require('fs').readFileSync(f).toString('base64')) }); } catch (e) { console.log(`${t.id} [${t.what}, ${t.where}] FAILED after ${Math.round((Date.now() - at) / 1000)} s: ${e.message}`); throw e; }
    const g = take(r.text, { shots: { [t.id]: t.seconds } }); console.log(`${t.id} [${t.what}, ${t.where}, ${t.from}-${t.to} s] ${Math.round((Date.now() - at) / 1000)} s, tokens ${last.in} in ${last.out} out, ended ${last.end}, thought ${last.thought}`); for (const f of g.findings) console.log(`    ${f.kind} ${f.where} ${f.shots.map((s) => s.time).join('/')} s, sure ${f.confidence}: ${f.seen}`); for (const x of g.refused) console.log(`    refused: ${x}`); return r;
  } });
  console.log(`SCORE ${name} ctx=${process.env.NUM_CTX || 'default'} think=${process.env.THINK || 'default'}: ${JSON.stringify(score)}`);
})().catch((e) => { console.log(`SCORE ${name}: could not finish: ${e.message}`); process.exitCode = 1; });
