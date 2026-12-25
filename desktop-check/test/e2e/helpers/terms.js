'use strict';
// Says yes to the terms of use for a test's own data folder, before the program opens. Without it BurstShot records nothing.
// The version is far above any real one, so a new text doesn't stop the tests; terms.js tests the question itself.
const fs = require('fs'); const path = require('path');
const agree = (dataDir) => { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(path.join(dataDir, 'terms.json'), JSON.stringify({ version: 1000000, at: new Date().toISOString(), app: 'test' })); return dataDir; };
module.exports = { agree };
