/* v42-badges.test.js — owner: "the badges (⭐ 🛡 🩸 under the feet, by the HP bar) must sit on top of the board; they sink
 * under the squares". Guards the fix: the HP-bar row and the badge pills live in the per-unit status box of the status layer
 * (above every square and figure), that box never clips, and the row ends on the square's bottom edge (under the feet). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('V42 badges: HP bar + badges are in the status layer, which sits above the figures', () => {
  const js = rd('js/ui-board.js');
  assert.match(js, /u\.st = h\('div\.u-st', \{ 'data-id': p\.id \}, u\.hpw, u\.bdgs, u\.gly\)/, 'HP-bar row and badges share the status box');
  assert.doesNotMatch(js, /u\.el\.appendChild\(u\.hpw\)/, 'the HP bar no longer lives inside its figure (the row in front covered it)');
  const order = js.match(/el\.appendChild\(sqLayer\); el\.appendChild\(unitLayer\); el\.appendChild\(stLayer\);/);
  assert.ok(order, 'status layer comes after squares and units');
  const css = rd('css/board.css');
  const z = (sel) => { const m = css.match(new RegExp('\\' + sel + '\\{[^}]*z-index:(\\d+)')); return m ? +m[1] : null; };
  assert.ok(z('.b-status') > 10 + 12, 'status layer above every unit row (units are z 10 + row; boards ≤ 12 rows)');
});

test('V42 badges: the status box does not clip and the row stays inside the square bottom (under the feet)', () => {
  const css = rd('css/board.css');
  const blk = css.slice(css.indexOf('/* ===== V42:badges ===== */'), css.indexOf('/* ===== /V42:badges ===== */'));
  assert.ok(blk.length > 50, 'V42 block present');
  assert.match(blk, /\.u-st\{ overflow:visible; \}/);
  assert.match(blk, /\.u-hp\{ top:calc\(100% - 6px\); \}/);
  assert.match(blk, /\.match\.desk \.u-hp\{ top:calc\(100% - 8px\); \}/);
  assert.match(blk, /\.u-bdgs[^{]*\{ top:calc\(100% - 3px\); \}/);
});
