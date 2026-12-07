/* v42-badges.test.js — owner: "the badges (⭐ 🛡 🩸 under the feet, by the HP bar) must sit on top of the board; they sink
 * under the squares". Guards the fix: the HP-bar row and the badge pills live in the per-unit status box of the status layer
 * (above every square and figure), that box never clips, and the row ends on the square's bottom edge (under the feet). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('V42 badges (V7): HP bar + badges are in the status layer, above the squares, slotted in with the figure rows', () => {
  const js = rd('js/ui-board.js');
  assert.match(js, /u\.st = h\('div\.u-st', \{ 'data-id': p\.id \}, u\.hpw, u\.bdgs, u\.gly\)/, 'HP-bar row and badges share the status box');
  assert.doesNotMatch(js, /u\.el\.appendChild\(u\.hpw\)/, 'the HP bar no longer lives inside its figure (the row in front covered it)');
  const order = js.match(/el\.appendChild\(sqLayer\); el\.appendChild\(unitLayer\); el\.appendChild\(stLayer\);/);
  assert.ok(order, 'status layer comes after squares and units');
  const css = rd('css/board.css');
  /* V7 (owner: «значки жизни не пиши поверх игроков, сейчас ты закрываешь фигурки этими точками»): the status layer makes no
     stacking context, each status box takes its unit's z (10 + row): above the squares and its own figure, under the row in
     front — the HP row under the feet never paints over the head of the piece standing in front */
  const blk = css.match(/\.b-status\{[^}]*\}/);
  assert.ok(blk, '.b-status rule');
  assert.doesNotMatch(blk[0], /z-index/, 'no stacking context of its own');
  assert.match(js, /if \(u\.st\) \{ u\.st\.style\.transform = tr; u\.st\.style\.zIndex = String\(10 \+ p\.r\); \}/, 'the status box takes its unit row z');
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
