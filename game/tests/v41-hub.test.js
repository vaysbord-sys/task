/* v41-hub.test.js — owner's V41 notes on the hub and the final screen:
 *  N1 nobody hides behind a "?" (a 🎲 rival is a real army in full colour, and the match is played against it),
 *  N2 characters in the centre (carousel), every action in the bottom thumb zone,
 *  N8 the final screen: winning King LEFT, MVP RIGHT, both labelled; an even result is a TRADE / РАЗМЕН. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const I = BC.i18n;

const JS = path.join(__dirname, '..', 'js');
const SRC = fs.readFileSync(path.join(JS, 'ui-screens.js'), 'utf8');
const CSS = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
const block = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return i >= 0 && j > i ? src.slice(i, j) : ''; };
const HUB = block(SRC, 'var hub = {};', 'hub.unmount');
const RES = block(SRC, 'results.mount = function', 'results.unmount');
const V41CSS = block(CSS, '/* ===== V41:hub =====', '/* ===== /V41:hub results ===== */');

test('V41 hub 1: every V41 string is in EN and RU; RU has no Latin words (MVP allowed)', () => {
  const keys = ['hub.vsMark', 'hub.reroll', 'res.role.winner', 'res.role.second', 'res.role.yourBest', 'res.role.rivalMvp', 'res.rival', 'res.blocksN', 'res.trade', 'res.tradeSub'];
  keys.forEach(k => {
    assert.ok(I.DICT.en[k], 'en ' + k); assert.ok(I.DICT.ru[k], 'ru ' + k);
    const latin = (String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g) || []).filter(w => w !== 'MVP');
    assert.deepEqual(latin, [], 'Latin in RU ' + k);
  });
  assert.equal(I.DICT.ru['res.trade'], 'РАЗМЕН!');
});

test('V41 hub 2 (N1): no "?" silhouette — the random rival is a real army, re-pickable, and the match uses the one shown', () => {
  assert.ok(HUB.length > 1000, 'hub source found');
  assert.match(HUB, /st\.shown = pickRival\(st\.army\)/, 'a real rival is picked on every visit');
  assert.match(HUB, /'data-testid': 'rival-dice'/, 'the 🎲 chip re-rolls the rival');
  assert.match(SRC, /st\.rival === 'random' && st\.shown && st\.shown !== st\.army \? st\.shown : st\.rival/, 'startMatch plays the rival that was shown');
  assert.match(V41CSS, /\.hub\.v41 \.hub-rival\.random \.fg-img\{ filter:none; \}/, 'the random rival is drawn in full colour');
  assert.match(V41CSS, /\.hub\.v41 \.hub-rival\.random::after\{ display:none; content:none; \}/, 'no "?" over the rival');
});

test('V41 hub 3 (N2): a swipe/drag/wheel carousel of Kings in the centre; all actions in the thumb zone; testids kept', () => {
  ['hub-car', 'army-prev', 'army-next', 'see-army', 'hub-army', 'vs-chip', 'difficulty', 'play', 'tutorial', 'campaign', 'friend', 'new-battle'].forEach(id =>
    assert.ok(HUB.indexOf("'data-testid', '" + id + "'") >= 0 || HUB.indexOf("'data-testid': '" + id + "'") >= 0, 'testid ' + id));
  ['pointerdown', 'pointermove', 'pointerup', "'wheel'"].forEach(ev => assert.ok(HUB.indexOf(ev) >= 0, 'carousel listens to ' + ev));
  assert.match(HUB, /h\('div\.hub-center\.hub-thumb',\s*diff,\s*play,/, 'difficulty and PLAY sit in the bottom thumb zone');
  assert.ok(HUB.indexOf("root.appendChild(stage)") < HUB.indexOf("root.appendChild(center)"), 'the stage comes before the controls');
});

test('V41 hub 4 (N8): final screen = winning King (left) then MVP (right), labelled; draws are a TRADE with both Kings', () => {
  assert.ok(RES.length > 1000, 'results source found');
  const iWin = RES.indexOf("'res-winner'"), iMvp = RES.indexOf("'res-mvp'");
  assert.ok(iWin > 0 && iMvp > iWin, 'the King is placed before (left of) the MVP');
  assert.match(RES, /rh-left\.rh-king/); assert.match(RES, /rh-right\.rh-mvp/);
  ['res.role.winner', 'res.role.yourBest', 'res.role.rivalMvp', 'res.role.second', 'res.trade'].forEach(k => assert.ok(RES.indexOf("T('" + k + "')") >= 0, 'label ' + k));
  assert.match(RES, /'res-trade-me'[\s\S]*'res-trade'[\s\S]*'res-trade-rival'/, 'trade: me | ⚔ TRADE | rival');
  assert.match(RES, /kingIsMvp/, 'the King-is-MVP case is handled');
  // the glow is UNDER the hero: drawn before the sprite and behind it (z-index 0 < 1)
  assert.match(RES, /h\('div\.rh-stage', h\('div\.rh-glow'\), fig\)/);
  assert.match(V41CSS, /\.rh-glow\{[^}]*z-index:0/); assert.match(V41CSS, /\.rh-fig\{[^}]*z-index:1/);
  // desktop: King on the left half, MVP on the right half
  assert.match(V41CSS, /\.res-hero\.rh-left\{ left:calc\(50% - /); assert.match(V41CSS, /\.res-hero\.rh-right\{ right:calc\(50% - /);
});
