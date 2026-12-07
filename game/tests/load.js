/* Loads the engine files into one BC namespace for node --test (BUILD_SPEC §1). Later files are optional. */
'use strict';
const path = require('path');
const BC = {};
['util', 'i18n', 'rng', 'data', 'data-campaign', 'engine', 'cards', 'ai', 'campaign', 'treasure', 'ai-treasure'].forEach(function (f) {
  const p = path.join(__dirname, '..', 'js', f + '.js');
  let m;
  try { m = require(p); } catch (e) { if (e.code === 'MODULE_NOT_FOUND' && String(e.message).indexOf(f + '.js') >= 0) return; throw e; }
  Object.assign(BC, m);
});
module.exports = BC;
