/* V3 "Brawl" round 3 (owner 2026-12-04: V3 is the default, a 3-minute intense match, V2-style rank emblems, an economy tune):
 * the default + one-time migration, the 3:00 clock, battle time charged to the V3 clock, the schedule API, ranks (+1 attack per
 * rank, the V2 titles, the rank-up floater), a King Bound by any spell, and the round-3 economy numbers
 * (docs/V3-mechanics.md §1, §4, §5, §7, §14.18). */
'use strict';
const test0 = require('node:test');
// round 5 switched natural events and spells off by data flag (COMBAT_M3.WX.off / SPELL.off); each test here turns them
// back on so their dormant code stays covered, and restores the shipped defaults after
const test = function (name, fn) {
  return test0(name, function (t) {
    const C = CM, done = function () { C.WX.off = true; C.SPELL.off = true; };
    C.WX.off = false; C.SPELL.off = false;
    let r; try { r = fn(t); } catch (e) { done(); throw e; }
    if (r && typeof r.then === 'function') return r.then(function (v) { done(); return v; }, function (e) { done(); throw e; });
    done(); return r;
  });
};
const assert = require('node:assert/strict');
require('./m3-helpers.js').CM.SPELL.woundOnly = false;   // round 7: spells are wound-only by default; the per-army effects stay covered here
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
Object.assign(BC, require('../js/data-generals.js'));
global.BC = BC;
Object.assign(BC, require('../js/data-v3.js'));
const U3 = require('../js/ui-m3.js').m3ui;
const UA = require('../js/ui-app.js');
const { E, CM, mk, at, phase, quietMove, K1, K2 } = require('./m3-helpers.js');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
BC.ui = BC.ui && BC.ui.T ? BC.ui : { T: (k, v) => BC.t(k, v), lang: () => 'en', h: () => null };
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('m3 r3 1: V3 is the default for new matches; every save moves to V3 once (mechR3); a later explicit pick sticks', () => {
  assert.equal(UA.app.SETTINGS0.mech, 'v3');
  assert.equal(UA.app.normMech(undefined), 'v3');
  const src = rd('js/ui-app.js');
  const a = src.indexOf("if (!settings.mechV3) { settings.mech = 'v1'; settings.mechV3 = true; }");
  const b = src.indexOf("if (!settings.mechR3) { settings.mech = 'v3'; settings.mechR3 = true; }");
  assert.ok(a > 0 && b > a, 'the round-3 move runs after the old V1 move, so a fresh save ends on V3');
  // setMech saves the whole settings object (mechR3 included), so an explicit V1 / V2 pick is not undone on the next boot
  assert.match(src, /function setMech\(v\) \{[\s\S]{0,160}settings\.mech = v; saveSettings\(\);/);
});

test('m3 r3 2 (round 4): a V3 match runs a 4:00 clock (COMBAT_M3.SCHED.ms); V1 / V2 keep 5:00; ?clock= still overrides', () => {
  assert.equal(CM.SCHED.ms, 240000); assert.equal(CM.SCHED.base, 180000); assert.equal(BC.data.MATCH_MS, 300000);
  const src = rd('js/ui-app.js');
  assert.match(src, /if \(mech === 'v3' && C3 && C3\.SCHED\) return C3\.SCHED\.ms;/);
  assert.match(src, /clock: \{ ms: matchMs\(tier === 'v4' \? mech : 'v1'\) \}/);
  // the 4:00 table in the flat names (docs / tests): the 3:00 base stretched ×1.4 after the 0:30 opening
  assert.deepEqual(CM.PHASE_MS, { brawl: 30000, recruit: 44000, mayhem: 58000 });
  assert.deepEqual(CM.PHASE_PLY, { brawl: 20, recruit: 29, mayhem: 39 });
  assert.equal(CM.SLOT_MS, 18200); assert.equal(CM.TICK_MS, 42000); assert.equal(CM.MATCH_PLY, 160);
});

test('m3 r3 3: the V3 clock is real time — a battle screen holds it but its length is charged on close (V1 / V2: not)', async () => {
  const M = UA.match, c = M.clock, keep = M.state;
  try {
    M.state = mk(null);
    c.reset(180000); c.start();
    c.pause('cine'); await sleep(90); c.resume('cine');
    c.pause('menu');                                  // freeze the reading
    assert.ok(c.left() <= 180000 - 80, 'V3: the battle took ' + (180000 - c.left()) + ' ms off the clock');
    // a menu opened over the battle is free time
    c.resume('menu'); c.pause('cine'); c.pause('menu'); const l0 = c.left(); await sleep(90); c.resume('menu'); c.resume('cine'); c.pause('menu');
    assert.ok(l0 - c.left() < 40, 'a menu over the battle is not charged');
    // V1: a battle screen is not charged
    M.state = E.newMatch({ tier: 'v4', mech: 'v1', seed: 3, mode: 'hotseat', clock: { ms: 300000 } });
    c.reset(300000); c.start();
    c.pause('cine'); await sleep(90); c.resume('cine'); c.pause('menu');
    assert.ok(c.left() > 300000 - 40, 'V1: the battle screen holds the clock for free');
  } finally { c.reset(null); M.state = keep; }
});

test('m3 r3 4: E.m3.phase names the next grant tick (spell charge + chest) with its period; E.m3.due reads the clock column', () => {
  let s = mk(null, { clock: null });
  let ph = E.m3.phase(s);
  assert.deepEqual([ph.nextTick.k, ph.nextTick.ms, ph.nextTick.ply], [1, 30000, 20]);
  for (let k = 0; k < 39; k++) s = E.apply(s, quietMove(s)).state;
  ph = E.m3.phase(s);
  assert.equal(s.m3.phase, 'mayhem');
  assert.deepEqual([ph.nextTick.k, ph.nextTick.ms, ph.nextTick.per.ms, ph.nextTick.per.ply], [3, 100000, 42000, 28]);
  assert.deepEqual([ph.nextSlot.ms, ph.nextSlot.kind], [76200, 'weather']);
  const t = mk(null);
  t.m3.stamped = true; t.m3.t = 39999;
  assert.equal(E.m3.due(t, 40000), false); t.m3.t = 40000; assert.equal(E.m3.due(t, 40000), true);
});

test('m3 r3 5: ranks like V2 — +1 attack per rank (Rank +5 at rank 5), the V2 titles, ⭐ per rank and «⭐4» beyond 3', () => {
  assert.equal(CM.RANK_ATK_MAX, CM.RANK_MAX);
  [1, 2, 3, 4, 5].forEach(function (w) {
    const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: w, promoted3: true }], p2: [K2, { sq: 'd6', cls: 'R', promoted3: true }] }), 'brawl');
    const o = E.odds(s, 'd4', 'd6');
    assert.deepEqual(o.atk.lines.filter(l => l.kind === 'rank').map(l => l.value), [w], 'rank ' + w + ': «Rank +' + w + '» in the battle window');
  });
  assert.equal(U3.starsText(1), '⭐'); assert.equal(U3.starsText(3), '⭐⭐⭐'); assert.equal(U3.starsText(5), '⭐5');
  assert.equal(BC.t('m3.rank.5'), 'Immortal of History');
  assert.equal(U3.rankUpText(2), '⭐⭐ Seasoned · attack +2');
  assert.equal(U3.rankUpText(5), '⭐5 Immortal of History · attack +5');
  const ru = BC.i18n.fill(BC.i18n.DICT.ru['m3.rank.up'], { stars: '⭐⭐', title: BC.i18n.DICT.ru['rank.t2'], n: 2 });
  assert.equal(ru, '⭐⭐ Бывалый · атака +2');
  // the battle window shows the V3 lines (V2's plate row): Rank first, with RU labels and emoji marks
  const V2U = require('../js/ui-v2.js');
  const lines = V2U.linesOf([{ kind: 'rank', value: 3, label: 'Rank' }, { kind: 'theft', value: -3, label: 'Theft' }], 'att', true);
  assert.deepEqual(lines.map(l => l.txt), ['Rank +3', 'Theft −3']);
  assert.equal(lines[1].up, false);
  const dl = V2U.linesOf([{ kind: 'bound', value: -2, label: 'Bound' }, { kind: 'spear', value: 2 }], 'def', true);
  assert.deepEqual(dl.map(l => [l.num, l.up]), [['−2', true], ['+2', false]], 'a defence minus is good news for the attacker');
  const fx = rd('js/ui-fx.js');
  assert.match(fx, /if \(mechV2 \|\| mechM3\) \{\s+\/\/ V2: the modifier lines ride/);
  assert.match(rd('js/ui-hud.js'), /cc-rank-atk/);
});

test('m3 r3 6 (round 4): the King Bind is gone — no spell touches the King; a footprint holding only the King is not a target', () => {
  assert.equal(CM.SPELL.kingBind, false);
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [{ sq: 'e7', cls: 'K' }, { sq: 'a6', cls: 'P' }] }, { armies: { p1: 'maurya', p2: 'china' } }), 'mayhem');
  s.players.p1.m3.spell = 1;
  assert.throws(() => E.apply(s, { type: 'spell', at: 'e6' }), 'only the King inside: illegal');
  const r = E.apply(s, { type: 'spell' });                      // the random zone finds the pawn, never binds the King
  assert.equal(at(r.state, 'e7').m3.st.bound, false);
  assert.equal(at(r.state, 'a6').m3.st.bound, true);
  assert.equal(BC.ai._m3.TUNE3.kingBind, undefined);
});

test('m3 r3 7 (round 5): the economy — no chest, cap 24, kill purses, prices 6/10/10/15; Queen at rank 4', () => {
  assert.deepEqual(CM.GOLD, { cap: 24 });
  assert.deepEqual(CM.PRICE, { P: 6, N: 10, B: 10, R: 15 });
  assert.equal(CM.QUEEN_RANK, 4); assert.equal(CM.QUEEN_CAP, 2);
  const T3 = BC.ai._m3.TUNE3;
  assert.equal(T3.buyMinor, 0.35); assert.equal(T3.buyPawn, 0.75);
});
