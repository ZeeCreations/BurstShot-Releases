'use strict';
// Opens a published program on this test machine and takes one picture of each of its main screens, for the model to look at.
// A blank machine: no account, nobody's data.
//   node screens.js <program.exe> <out folder> <screen> [<screen> ...]     a screen is a name that the program's showTab() knows
const fs = require('fs'); const path = require('path'); const { _electron } = require('playwright-core'); const [exe, out, ...screens] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true }); const app = await _electron.launch({ executablePath: exe, args: [], timeout: 120000 }); const page = await app.firstWindow(); await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(15000); const list = []; let n = 0; const size = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getContentSize())); console.log(`windows: ${JSON.stringify(size)}`);
  const take = async (id) => { const file = `${id}.png`; await page.screenshot({ path: path.join(out, file) }); const small = (await page.screenshot({ type: 'jpeg', quality: 35, scale: 'css' })).toString('base64'); for (let i = 0; i < small.length; i += 8000) console.log(`PICTURE ${id} ${small.slice(i, i + 8000)}`); /* a blank machine: anybody may see these */ list.push({ id, what: id, where: '', say: '', pictures: [{ file, time: ++n * 10, stood: 9, bad: false }] }); console.log(`picture of ${id}`); }; await take('first');
  for (const s of screens) { const ok = await page.evaluate((x) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); if (typeof window.showTab !== 'function') return false; window.showTab(x); return true; }, s); if (!ok) { console.log(`no showTab for ${s}`); const b = page.locator(`[data-tab="${s}"]`).first(); await b.evaluate((e) => e.click()); } await page.waitForTimeout(9000); await take(s); }
  fs.writeFileSync(path.join(out, `${path.basename(out)}.json`), JSON.stringify(list, null, 1)); await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
