/* V5 generals' banter in the match HUD (js/ui-hud.js V5:generals, docs/V5-generals.md §5): react() items map to the
 * speaker's HUD section (bottom = home side), the bubble placement never touches the board squares on phones and keeps
 * its tail on the medallion, index.html loads data-generals.js right after data-lines.js, M.act calls the director after
 * the battle screen, and the RU «bullseye» idiom is gone from every string. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
require('../js/ui-app.js');
const HUD = require('../js/ui-hud.js').hud;
const G = require('../js/data-generals.js').generals;
const L = require('../js/data-lines.js').lines;
const E = BC.engine, AI = BC.ai;
const ROOT = path.join(__dirname, '..');
const V = HUD._v5;

test('V5 generals UI 1: genSlot / genPlan — the home side speaks from the bottom banner, the other from the top', () => {
  assert.equal(V.genSlot('p1', 'p1'), 'bottom');
  assert.equal(V.genSlot('p2', 'p1'), 'top');
  assert.equal(V.genSlot('p2', 'p2'), 'bottom');
  assert.equal(V.genSlot('p1', 'p2'), 'top');
  assert.deepEqual(V.genPlan([], 'p1'), []);
  assert.deepEqual(V.genPlan(null, 'p1'), []);
  // real exchanges from an AI-vs-AI match: line at once, retort ~1.2 s later in the OTHER section
  const s0 = E.newMatch({ board: 'sekigahara8', tier: 'v4', mode: 'ai', armies: { p1: 'tokugawa', p2: 'china' }, ai: { p1: 'veteran', p2: 'veteran' }, human: [], seed: 11 });
  let s = s0, mem = G.newMemory(), plans = [];
  for (let i = 0; i < 160 && !s.over; i++) {
    const a = AI.choose(s, { level: 'veteran', side: s.turn, seed: 11, budget: 30 });
    if (!a) break;
    const r = E.apply(s, a);
    const out = G.react({ prev: s, next: r.state, events: r.events, side: 'p2', memory: mem });
    if (out.length) plans.push(V.genPlan(out, 'p2'));
    s = r.state;
  }
  assert.ok(plans.length >= 6, 'at least 6 exchanges (' + plans.length + ')');
  plans.forEach(pl => {
    assert.equal(pl[0].role, 'line'); assert.equal(pl[0].at, 0);
    assert.equal(pl[0].slot, pl[0].side === 'p2' ? 'bottom' : 'top');
    assert.ok(G.MOODS.indexOf(pl[0].mood) >= 0);
    if (pl[1]) {
      assert.equal(pl[1].role, 'retort'); assert.notEqual(pl[1].side, pl[0].side); assert.notEqual(pl[1].slot, pl[0].slot);
      assert.ok(pl[1].at >= 1500 && pl[1].at <= 2200, 'retort ~1.8 s (V53: time to read the line first)');
    }
    pl.forEach(x => assert.ok(x.ttl >= 2500 && x.ttl <= 4000, '~3 s on screen'));
  });
  // every advisor event the bubble can show has a valid mood
  Object.keys(V.ADV_MOOD).forEach(k => assert.ok(G.MOODS.indexOf(V.ADV_MOOD[k]) >= 0, k));
});

// measured phone layouts (Playwright): board squares, the medallion in each banner, the clock / menu bar
const PHONES = {
  '390x844': { w: 390, h: 844, board: { l: 3, t: 205, r: 387, b: 589 }, top: { l: 240, t: 130, r: 280, b: 170 }, bottom: { l: 240, t: 656, r: 280, b: 696 }, bar: { l: 214, t: 10, r: 373, b: 58 } },
  '360x640': { w: 360, h: 640, board: { l: 3, t: 125, r: 355, b: 477 }, top: { l: 214, t: 62, r: 250, b: 98 }, bottom: { l: 214, t: 544, r: 250, b: 580 }, bar: { l: 188, t: 10, r: 343, b: 54 } }
};
const meet = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const measureFor = chars => w => Math.ceil(chars * 7.2 / (w - 24)) * 16.5 + 26;   // ~13 px text, name row + padding

test('V5 generals UI 2: phone bubbles never touch the board squares; the tail sits on the medallion', () => {
  Object.keys(PHONES).forEach(k => {
    const P = PHONES[k];
    ['top', 'bottom'].forEach(slot => [20, 40, 55, 70, 75].forEach(chars => {
      const p = V.genPlace({ w: P.w, h: P.h, board: P.board, med: P[slot], slot, desk: false, maxW: 340, measure: measureFor(chars), avoid: [P.bar] });
      const box = { l: p.left, t: p.top, r: p.left + p.w, b: p.top + p.h };
      const where = k + ' ' + slot + ' ' + chars + ' chars → ' + p.pl + ' ' + JSON.stringify(box);
      assert.ok(p.fit, where + ' fits its band');
      assert.ok(!meet(box, P.board), where + ' overlaps the board');
      assert.ok(box.l >= 0 && box.r <= P.w && box.t >= 0 && box.b <= P.h, where + ' on screen');
      const m = P[slot];
      if (p.pl === 'above') {
        assert.ok(box.b <= m.t, where + ' above the medallion');
        assert.ok(!meet(box, P.bar), where + ' clear of the clock / menu');
        const tx = box.l + p.tail; assert.ok(tx >= m.l && tx <= m.r, where + ' tail over the medallion');
      } else {
        assert.equal(p.pl, 'left');
        assert.ok(box.r <= m.l, where + ' left of the medallion');
        const ty = box.t + p.tail; assert.ok(ty >= m.t && ty <= m.b, where + ' tail at the medallion');
      }
    }));
  });
  // short lines go above the medallion where there is room (390×844, both sides)
  const P = PHONES['390x844'];
  assert.equal(V.genPlace({ w: P.w, h: P.h, board: P.board, med: P.top, slot: 'top', desk: false, maxW: 340, measure: measureFor(40), avoid: [P.bar] }).pl, 'above');
});

test('V5 generals UI 3: desktop bubbles sit beside the medallion, right of the board, inside the screen', () => {
  const board = { l: 360, t: 90, r: 1080, b: 810 };
  [{ l: 1350, t: 100, r: 1406, b: 156 }, { l: 1350, t: 224, r: 1406, b: 280 }].forEach(med => [30, 75].forEach(chars => {
    const p = V.genPlace({ w: 1440, h: 900, board, med, slot: 'top', desk: true, maxW: 300, measure: measureFor(chars) });
    assert.equal(p.pl, 'left');
    assert.ok(p.left >= board.r, 'right of the board');
    assert.ok(p.left + p.w <= med.l, 'left of the medallion');
    const ty = p.top + p.tail; assert.ok(ty >= med.t && ty <= med.b, 'tail at the medallion');
    assert.ok(p.top >= 0 && p.top + p.h <= 900);
  }));
});

test('V5 generals UI 4: wiring — index.html, M.act, the HUD hooks, the CSS block', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(html.split('js/data-generals.js"').length - 1, 1, 'one tag');
  const i = html.indexOf('js/data-lines.js"'), j = html.indexOf('js/data-generals.js"');
  assert.ok(i > 0 && j > i && (html.slice(i, j).match(/<script/g) || []).length === 1, 'directly after data-lines.js');
  const app = fs.readFileSync(path.join(ROOT, 'js', 'ui-app.js'), 'utf8');
  const act = app.slice(app.indexOf('M.act = function'), app.indexOf('M.attack = function'));
  const k = act.indexOf('BC.hud.generals(prev, res.events)'), play = act.indexOf('M.play(prev, res.events'), after = act.lastIndexOf('M.after()');
  assert.ok(play > 0 && k > play && k < after, 'react() after the battle screen, before M.after()');
  assert.equal(typeof HUD.generals, 'function');
  assert.deepEqual(HUD.generals(null, []), [], 'no screen, no talk');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(css.indexOf('/* ===== V5:generals ===== */') >= 0 && css.indexOf('/* ===== /V5:generals ===== */') > css.indexOf('/* ===== V5:generals ===== */'));
  ['gloat', 'despair', 'rage', 'deadpan', 'heroic', 'panic'].forEach(m => assert.ok(css.indexOf('.gen-bub[data-mood="' + m + '"]') >= 0, 'mood tint ' + m));
  assert.ok(/html\.cine-up \.gen-bub\{ visibility:hidden/.test(css), 'hidden under the battle screen (V51:debug: an html class set by ui-fx.js, not body:has())');
});

test('V5 generals UI 5: the RU «bullseye» idiom is gone (i18n override block + the archer\'s win line)', () => {
  const I = BC.i18n.DICT;
  Object.keys(I.ru).forEach(key => assert.ok(!/яблочк/i.test(I.ru[key]), key + ': ' + I.ru[key]));
  assert.equal(I.ru['fx.perfect'], '+1'); assert.equal(I.en['fx.perfect'], 'PERFECT +1');
  assert.equal(I.ru['fx.perfectChip'], 'Точно +1'); assert.equal(I.en['fx.perfectChip'], 'Perfect +1');
  assert.equal(I.ru['pow.label'], 'Точный бросок'); assert.equal(I.en['pow.label'], 'Perfect');
  const src = fs.readFileSync(path.join(ROOT, 'js', 'i18n.js'), 'utf8');
  assert.ok(src.indexOf('// ===== V5:generals') > src.indexOf('// ===== /V5:battle =====') && src.indexOf('// ===== /V5:generals =====') > 0);
  const all = JSON.stringify(L.HERO) + JSON.stringify(L.CLASS) + JSON.stringify(L.GENERAL);
  assert.ok(!/яблочк/i.test(all), 'no bullseye idiom in data-lines.js');
  const win = L.CLASS.B.win.map(x => x[1]);
  win.forEach(t => { assert.ok(t.length <= 42 && !/[A-Za-z]/.test(t), t); });
});
