/* shell.test.js — V3 shell contracts that live outside the DOM (docs/V3.md §4.1–§4.4, §9.2): VIEW setting, progress
 * migration, army cycling, lesson cfgs on 8×8, the match clock's hold logic, glyph/badge SVG builders. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const UA = require('../js/ui-app.js');
const G = require('../js/ui-glyphs.js').glyphs;
const A = UA.app, M = UA.match, E = BC.engine;

test('shell 1: VIEW defaults to Heroes (cinematic), unknown values normalise, three ids', () => {
  assert.equal(A.SETTINGS0.view, 'cinematic');
  assert.deepEqual(A.VIEWS, ['cinematic', 'hybrid', 'classic']);
  assert.equal(A.normView('classic'), 'classic');
  assert.equal(A.normView('chess'), 'cinematic');
  assert.equal(A.normView(undefined), 'cinematic');
  assert.equal(A.SETTINGS0.cries, false);   // V41 (N3): synthetic battle cries default Off
});

test('shell 2: progress migration — an old tutorialDone marks all four lessons; new players start with none', () => {
  const old = A.migrateProgress({ tutorialDone: true, career: {} });
  assert.deepEqual(old.lessons, { move: true, fight: true, special: true, win: true });
  const fresh = A.migrateProgress({ career: {} });
  assert.deepEqual(fresh.lessons, { move: false, fight: false, special: false, win: false });
  assert.equal(fresh.tutorialDone, false);
  const part = A.migrateProgress({ lessons: { move: true, fight: true, special: true, win: true } });
  assert.equal(part.tutorialDone, true, 'all four done ⇒ tutorialDone');
});

test('shell 3: armies cycle through every playable army, never a hard-coded pair', () => {
  const ids = A.armyIds();
  assert.ok(ids.length >= 2);
  ids.forEach(a => assert.notEqual(A.otherArmy(a), a, a));
  const seen = new Set(); let a = ids[0];
  for (let i = 0; i < ids.length; i++) { seen.add(a); a = A.otherArmy(a); }
  assert.equal(seen.size, ids.length, 'otherArmy walks the whole list');
  for (let s = 0; s < 20; s++) ids.forEach(x => assert.notEqual(A.randomRival(x, s * 977), x));
});

test('shell 4: the four lessons build valid 8×8 matches with no clock, and the shell counts action goals', () => {
  const L = M.lessons();
  assert.deepEqual(L.map(x => x.id), ['move', 'fight', 'special', 'win']);
  L.forEach(lsn => {
    ['tokugawa', 'maurya'].forEach(army => {
      const cfg = M.lessonCfg(lsn.id, army);
      assert.equal(BC.data.BOARDS[cfg.board].size, 8, lsn.id + ' on 8×8');
      assert.ok(!cfg.clock, lsn.id + ': lessons have no clock');
      assert.ok(!cfg.forceFaces, lsn.id + ': no forced faces');
      const s = E.newMatch(cfg);
      assert.equal(s.size, 8);
      assert.ok(s.board.filter(Boolean).length >= 3, lsn.id + ' has troops');
    });
  });
  assert.equal(L[0].goal.kind, 'reach'); assert.equal(typeof L[0].flag, 'string');
  assert.equal(L[1].goal.kind, 'attacks'); assert.equal(L[2].goal.kind, 'special'); assert.equal(L[3].goal.kind, 'win');
});

test('shell 5: the clock holds while any reason is set and only runs for a live clock match', () => {
  const C = M.clock;
  M.state = { over: null, cfg: { clock: { ms: 300000 } } };
  C.reset(300000);
  assert.equal(C.left(), 300000);
  assert.equal(C.running(), false, 'not started before the first turn');
  C.start();
  C.pause('cine'); C.pause('menu');
  assert.equal(C.running(), false);
  assert.deepEqual(C.holds().sort(), ['cine', 'menu']);
  C.resume('cine');
  assert.equal(C.running(), false, 'still held by the menu');
  C.resume('menu');
  assert.equal(C.holds().length, 0);
  C.set(40000);
  assert.ok(C.left() <= 40000 && C.left() > 39000);
  assert.equal(C.fmt(299001), '4:60'.replace('4:60', '5:00'));
  assert.equal(C.fmt(59000), '0:59');
  assert.equal(C.fmt(0), '0:00');
  C.reset(null);
  assert.equal(C.left(), null, 'no clock in lessons / missions');
  M.state = null;
});

test('shell 6: glyph and badge builders return chunky SVG for every class, team and badge kind', () => {
  ['K', 'Q', 'R', 'B', 'N', 'P'].forEach(cls => ['tk', 'mr', 'cn'].forEach(team => {
    const s = G.svg(cls, team);
    assert.ok(s.startsWith('<svg'), cls + team);
    assert.ok(s.includes('url(#bcg-' + team + ')'), 'team gradient ' + team);
    assert.ok(s.includes('paint-order="stroke"'));
  }));
  ['star', 'shield', 'drop', 'bolt', 'crown', 'plus'].forEach(k => {
    const s = G.badge(k, 3);
    assert.ok(s.startsWith('<svg') && s.includes('bcb-' + k), k);
  });
  assert.ok(G.badge('plus', 2).includes('+2'));
  assert.ok(!G.badge('star', 1).includes('<text'), 'no digit for a single badge');
  const defs = G.defsMarkup();
  ['tk', 'mr', 'cn'].forEach(t => assert.ok(defs.includes('id="bcg-' + t + '"'), 'defs ' + t));
});

test('shell 7: no 6×6 entry point is left in the shell files', () => {
  ['ui-app.js', 'ui-screens.js', 'ui-glyphs.js'].forEach(f => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
    assert.ok(!/dhauli6|skirmish6|board\.6|howto\.r3b|playSheet\(/.test(src), f);
  });
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ['ui-glyphs.js', 'd20.js', 'maps.js', 'ui-history.js'].forEach(f => assert.equal(html.split('js/' + f + '"').length - 1, 1, 'one tag for ' + f));
});
