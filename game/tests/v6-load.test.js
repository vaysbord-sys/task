'use strict';
// V6 load speed: the asset manifest lists real runtime files, the preloader is safe without a DOM, and index.html
// loads both, so hero art and VFX are warmed after boot instead of fetched mid-battle.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
test('asset manifest lists existing cut/vfx/ui images', () => {
  global.BC = {}; require('../js/asset-manifest.js');
  const list = global.BC.ASSETS;
  assert.ok(Array.isArray(list) && list.length >= 30, 'manifest has the runtime art');
  list.forEach(u => assert.ok(fs.existsSync(path.join(ROOT, u)), 'exists: ' + u));
  ['assets/cut', 'assets/vfx'].forEach(d => assert.ok(list.some(u => u.startsWith(d)), d + ' covered'));
  fs.readdirSync(path.join(ROOT, 'assets/cut')).filter(f => f.endsWith('.webp')).forEach(f => assert.ok(list.includes('assets/cut/' + f), 'manifest is current: ' + f + ' (run node tools/build.js)'));
});
test('preloader loads in Node without a DOM and exposes its API', () => {
  global.BC = {}; delete require.cache[require.resolve('../js/preload.js')]; require('../js/preload.js');
  assert.strictEqual(typeof global.BC.preload.first, 'function');
  assert.deepStrictEqual(global.BC.preload.stats(), { done: 0, queued: 0, active: 0, total: 0 });
});
test('index.html loads manifest then preloader, and shows a static boot splash', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const a = html.indexOf('js/asset-manifest.js'), b = html.indexOf('js/preload.js');
  assert.ok(a > 0 && b > a, 'manifest before preload');
  assert.match(html, /<div id="app" class="app"><div class="boot"/);
});
