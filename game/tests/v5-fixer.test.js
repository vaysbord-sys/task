/* V5 QA fixes: the general's bubble never lands on the view toggle under the board (phone), the d20 faces are painted
 * without clip-path (the battle screen ran at 2-14 fps on software GL), every Higgsfield VFX sprite is declared and on
 * disk, a grown die grows upward, and no RU string uses «царапин…» / «яблочк…». */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
require('../js/ui-app.js');
const HUD = require('../js/ui-hud.js').hud;
const ROOT = path.join(__dirname, '..');
const V = HUD._v5;

// measured phone layouts (Playwright, V5 build): board, medallions, clock bar and the Heroes/Hybrid/Figures toggle
const PHONES = {
  '390x844': { w: 390, h: 844, board: { l: 3, t: 205, r: 387, b: 589 }, top: { l: 267, t: 131, r: 307, b: 171 }, bottom: { l: 264, t: 654, r: 310, b: 699 },
    bar: { l: 215, t: 10, r: 374, b: 58 }, seg: { l: 235, t: 599, r: 387, b: 641 } },
  '360x640': { w: 360, h: 640, board: { l: 3, t: 125, r: 355, b: 477 }, top: { l: 243, t: 62, r: 279, b: 98 }, bottom: { l: 241, t: 542, r: 282, b: 583 },
    bar: { l: 189, t: 10, r: 344, b: 54 }, seg: { l: 205, t: 489, r: 357, b: 531 } }
};
const meet = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const measureFor = (chars, tight) => w => Math.ceil(chars * (tight ? 6.6 : 7.2) / (w - 24)) * (tight ? 15 : 16.5) + 26;

test('V5 fixer 1: the bottom general bubble never covers the view toggle, any line length (the tight style is the fallback)', () => {
  Object.keys(PHONES).forEach(k => {
    const P = PHONES[k];
    [20, 40, 70, 95, 122].forEach(chars => {
      const o = { w: P.w, h: P.h, board: P.board, med: P.bottom, slot: 'bottom', desk: false, maxW: 340, measure: measureFor(chars), avoid: [P.bar, P.seg] };
      let p = V.genPlace(o);
      if (!p.fit || p.clash) p = V.genPlace(Object.assign({}, o, { measure: measureFor(chars, true) }));
      const box = { l: p.left, t: p.top, r: p.left + p.w, b: p.top + p.h };
      const where = k + ' ' + chars + ' chars → ' + p.pl + ' ' + JSON.stringify(box);
      assert.ok(!meet(box, P.seg), where + ' covers the view toggle');
      assert.ok(!meet(box, P.board), where + ' covers the board');
      assert.ok(box.b <= P.h && box.t >= 0, where + ' off screen');
    });
  });
});

test('V5 fixer 2: d20 faces are plain filled triangles (no per-face clip-path; V51:fix: on one canvas); a grown die is lifted by half its growth', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/d20.js'), 'utf8');
  const css = src.slice(src.indexOf('var CSS ='), src.indexOf('var injected'));
  assert.ok(!/clip-path\s*:/.test(css), 'no clip-path in the d20 CSS');
  assert.ok(!/preserve-3d|\.d20-f\{/.test(css), 'V51:fix: no CSS-3D face layers');
  assert.match(src, /ctx\.closePath\(\); ctx\.fillStyle = ctx\.strokeStyle = shade\(col, dim\); ctx\.fill\(\);/, 'each face is one filled triangle');
  assert.ok(/var lift = s > 1 \? \(s - 1\) \* size \* 0\.5 : 0;/.test(src), 'grow lifts the body');
});

test('V5 fixer 3: all 15 Higgsfield VFX sprites are declared and exist', () => {
  const src = fs.readFileSync(path.join(ROOT, 'assets/vfx/sprites.js'), 'utf8');
  const sandbox = { window: {} }; sandbox.window.BC = {};
  new Function('window', 'BC', src)(sandbox.window, sandbox.window.BC);
  const ids = sandbox.window.BC.VFX_SPRITES;
  const fx = fs.readFileSync(path.join(ROOT, 'js/ui-fx.js'), 'utf8');
  const kinds = (fx.match(/var VFX_KIND = \{([^}]*)\}/)[1].match(/fx_[a-z]+/g));
  assert.equal(ids.length, 15);
  ids.forEach(id => assert.ok(fs.existsSync(path.join(ROOT, 'assets/vfx', id + '.webp')), id + '.webp'));
  kinds.forEach(id => assert.ok(ids.indexOf(id) >= 0, id + ' declared'));
});

test('V5 fixer 4: no RU string says «царапин…» (the band is «Ранение») or «яблочк…»', () => {
  ['js/i18n.js', 'js/data-lines.js', 'js/data-generals.js', 'js/data.js', 'js/ui-fx.js', 'js/ui-hud.js', 'js/ui-screens.js'].forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/[Цц]арапин|ЦАРАПИН/.test(src), f + ' says царапин…');
    assert.ok(!/[Яя]блочк/.test(src), f + ' says яблочк…');
  });
});
