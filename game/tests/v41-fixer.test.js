/* v41-fixer.test.js — QA fixes on top of V41: the final screen never leaves the right slot empty, battle cries reset Off
 * for v3-era saved settings, the King-in-danger "!" sits at the feet, the stop-dial / win-halo layout guards. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const I = BC.i18n;
const JS = path.join(__dirname, '..', 'js');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('V41 fixer 1: new strings exist in EN and RU, RU without Latin words; plural "1 block"', () => {
  ['res.blocks1', 'res.role.yourKing', 'res.role.beaten', 'res.guardKing', 'fx.stopHint'].forEach(k => {
    assert.ok(I.DICT.en[k], 'en ' + k); assert.ok(I.DICT.ru[k], 'ru ' + k);
    assert.equal((String(I.DICT.ru[k]).match(/[A-Za-z]{2,}/g) || []).length, 0, 'ru Latin in ' + k);
  });
  assert.equal(I.DICT.en['res.blocks1'], '1 block');
  assert.match(I.DICT.en['res.guardKing'], /feet/);
});

test('V41 fixer 2: results podium falls back to the other King (labelled) instead of an empty right half', () => {
  const src = rd('js/ui-screens.js');
  assert.match(src, /res\.role\.yourKing/);
  assert.match(src, /res\.role\.beaten/);
  assert.doesNotMatch(src, /podium\.classList\.add\('solo'\)/);
  assert.doesNotMatch(src, /x\.k \+ ' K\.O\.'/, 'the stat line is translated (no hard-coded " K.O." in RU)');
});

test('V41 fixer 3: battle cries — a v3-era stored cries:true without the V41 mark is reset to Off (shell and audio agree)', () => {
  const app = rd('js/ui-app.js'), au = rd('js/audio.js');
  assert.match(app, /!settings\.criesV41\) \{ settings\.cries = false; settings\.criesV41 = true; \}/);
  assert.match(app, /function setCries\(on\) \{ settings\.cries = !!on; settings\.criesV41 = true;/);
  assert.match(au, /s\.cries === true && s\.criesV41/);
  const UA = require('../js/ui-app.js');
  assert.equal(UA.app.SETTINGS0.cries, false);
  assert.equal(UA.app.SETTINGS0.criesV41, undefined, 'the mark must not come from defaults, or old saves would never migrate');
});

test('V41 fixer 4: layout guards — "!" at the feet, confetti from the feet, dial in the tray on desktop, short-desktop tray', () => {
  const css = rd('css/board.css'), fx = fs.readFileSync(path.join(JS, 'ui-fx.js'), 'utf8');
  const blk = css.slice(css.indexOf('/* ===== V41:fixer ===== */'), css.indexOf('/* ===== /V41:fixer ===== */'));
  assert.match(blk, /\.u-alert\{[^}]*bottom:calc\(9% \+ 4px\)/);
  assert.match(blk, /max-height:820px/);
  assert.match(blk, /\.cine-v4 \.pf-chip\{ top:-11px/);
  assert.match(fx, /c\.style\.top = \(p\.y \+ S \* 0\.94\) \+ 'px'/, 'confetti starts at the feet');
});
