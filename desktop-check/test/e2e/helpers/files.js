'use strict';
// Finds the files of a shot: every name starts with the shot's own stamp, so tests ask for the part after it.
const fs = require('fs'); const path = require('path');
const part = (dir, end) => { const f = fs.readdirSync(dir).find((x) => x.endsWith(`_${end}`)); return path.join(dir, f || `missing_${end}`); };
const has = (dir, ...ends) => ends.every((e) => fs.existsSync(part(dir, e)));
const frames = (dir) => fs.readdirSync(dir).filter((f) => /_frame-\d+\.(jpg|webp|avif)$/.test(f)).sort().map((f) => path.join(dir, f));
module.exports = { part, has, frames };
