/* Runner shim: Node ≥ 21 treats `node --test tests/` as a module path, not a folder to scan.
 * Requiring this folder runs every *.test.js in it (one process), so the package script works on Node 18–22+. */
'use strict';
const fs = require('fs');
const path = require('path');
fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort().forEach(f => require(path.join(__dirname, f)));
