/* V3 "Brawl" — regression tests for the V3 QA report fixes (Kamikaze slam cap, clock-driven schedule, no hidden round
 * cap in a live timed match, the time-up board tally, the elixir super's slot, the phone bubble's free band). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
require('./m3-helpers.js').CM.SPELL.woundOnly = false;   // round 7: spells are wound-only by default; the per-army effects stay covered here
const fs = require('fs');
const path = require('path');
const { BC, E, CM, mk, at, phase, quietMove, K1, K2 } = require('./m3-helpers.js');
require('../js/ui-app.js');
const HUD = require('../js/ui-hud.js').hud;
const ROOT = path.join(__dirname, '..');

test('m3 QA #5: Kamikaze on a packed back-rank corner slams at most CM.SPELL.slams pieces; the rest are jammed, unhurt', function () {
  let s = E.newMatch({ tier: 'v4', mech: 'v3', seed: 5, mode: 'hotseat', clock: { ms: 300000 }, armies: { p1: 'tokugawa', p2: 'maurya' }, first: 0 });
  phase(s, 'brawl'); s.players.p1.m3.spell = 1;
  assert.strictEqual(s.turn, 'p1');
  const r = E.apply(s, { type: 'spell', at: 'g7' });
  const ev = r.events.find(function (e) { return e.t === 'm3spell'; });
  const slams = ev.hits.filter(function (h) { return h.effect === 'slam'; });
  assert.strictEqual(CM.SPELL.slams, 2);
  assert.strictEqual(slams.length, 2, 'two slams, not six');
  assert.strictEqual(ev.hits.filter(function (h) { return h.effect === 'jam'; }).length, 4);
  const hurt = ['f7', 'g7', 'h7', 'f8', 'g8', 'h8'].filter(function (sq) { const p = at(r.state, sq); return p && p.cls !== 'K' && p.hp < p.maxHp; });
  assert.strictEqual(hurt.length, 2);
  ['f7', 'g7', 'h7', 'f8', 'g8', 'h8'].forEach(function (sq) { const p = at(r.state, sq); if (p && p.cls !== 'K') assert.strictEqual(p.m3.st.stun, true, sq + ' stunned'); });
  assert.ok(!r.events.some(function (e) { return e.t === 'death'; }));
});

test('m3 QA #6: a live timed match (stamped a.t) follows the clock only — no ply fallback racing ahead', function () {
  let s = mk(null);
  for (let k = 0; k < 28 && !s.over; k++) s = E.apply(s, Object.assign({}, quietMove(s), { t: 1000 * (k + 1) })).state;
  assert.strictEqual(s.m3.stamped, true);
  assert.strictEqual(s.ply, 28);
  assert.strictEqual(s.m3.phase, 'chess', '28 plies in 28 s: still the chess opening (the ply column says ply 20)');
  s = E.apply(s, Object.assign({}, quietMove(s), { t: 30000 })).state;
  assert.strictEqual(s.m3.phase, 'brawl', 'round 3: brawl at 0:30 of play');
  // headless / untimed / unstamped: the ply column still drives it (round 3: 0:30 = ply 20)
  let u = mk(null);
  for (let k = 0; k < CM.PHASE_PLY.brawl; k++) u = E.apply(u, quietMove(u)).state;
  assert.strictEqual(u.m3.stamped, false); assert.strictEqual(u.m3.phase, 'brawl');
});

test('m3 QA #7: ROUND_CAP_V3 does not end a live, clock-stamped V3 match; it still guards headless ones', function () {
  let s = mk({ p1: [K1, { sq: 'c3', cls: 'R' }], p2: [K2, { sq: 'f6', cls: 'R' }] });
  let t = 0;
  const CAP = Math.max(BC.data.ROUND_CAP_V3, Math.ceil(CM.MATCH_PLY / 2));   // round 4: the 4:00 ply column (160 → 80 rounds)
  for (let k = 0; k < 2 * (CAP + 5) && !s.over; k++) { t += 500; s = E.apply(s, Object.assign({}, quietMove(s), { t: Math.min(t, CM.SCHED.ms - 1000) })).state; }
  assert.ok(!s.over, 'still playing at round ' + s.round);
  let u = mk({ p1: [K1, { sq: 'c3', cls: 'R' }], p2: [K2, { sq: 'f6', cls: 'R' }] });
  for (let k = 0; k < 2 * (CAP + 5) && !u.over; k++) u = E.apply(u, quietMove(u)).state;
  assert.ok(u.over && u.over.reason === 'time', 'the headless safety cap still applies');
});

test('m3 QA #8: the time-up event lists the troops on the board that score; material + bounty = total', function () {
  let s = mk({ p1: [K1, { sq: 'c3', cls: 'R' }, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'f6', cls: 'N' }] });
  s.players.p1.m3.bounty = 3;
  const r = E.apply(s, { type: 'timeUp' });
  const tu = r.events.find(function (e) { return e.t === 'timeUp'; });
  assert.deepStrictEqual(tu.board.p1.map(function (c) { return c.cls + c.pts; }), ['R5', 'P1']);
  assert.deepStrictEqual(tu.board.p2.map(function (c) { return c.cls + c.pts; }), ['N3']);
  assert.strictEqual(tu.score.p1.total, 6 + 3);
  assert.strictEqual(tu.board.p1.reduce(function (a, c) { return a + c.pts; }, 0) + tu.score.p1.bounty, tu.score.p1.total);
  assert.ok(r.state.over.board, 'the results screen gets the same lists');
});

test('m3 QA #1, #2: the V3 super row is wired — slot "super" is a pickable radio, arms super:true, no V1 chooser in V3', function () {
  const src = fs.readFileSync(path.join(ROOT, 'js/ui-fx.js'), 'utf8');
  assert.match(src, /SLOTS\.splice\(1, 0, 'super'\)/);
  assert.match(src, /C\.super = slot === 'hero' \|\| slot === 'super'/);
  assert.match(src, /op\.slot === 'super'/);
  assert.match(src, /canSp = !!opts\.chooser && !mechM3/);
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2, { sq: 'e5', cls: 'P' }] }), 'brawl');
  s.players.p1.elixir = 5;
  const rows = E.supersFor(s, 'd4', 'e5');
  const su = rows.find(function (x) { return x.slot === 'super'; });
  assert.ok(su && su.affordable && su.action.super === true);
  assert.ok(su.name && su.name.en, 'the super has a name (the hero\'s, else "Super")');
});

test('m3 QA #9: on a phone the bubble takes the free band of its widget, off the button row / indicators', function () {
  const V = HUD._v5;
  // bottom widget: board ends at 470, the button row 690–742; the bubble (50 tall) must not cross it
  const o = { w: 390, h: 844, board: { l: 4, t: 88, r: 386, b: 470 }, med: { l: 8, t: 650, r: 120, b: 794 }, slot: 'bottom', desk: false, maxW: 340,
    measure: function () { return 50; }, avoid: [{ l: 4, t: 4, r: 386, b: 52 }, { l: 132, t: 690, r: 300, b: 742 }], free: true };
  const p = V.genPlace(o);
  assert.ok(p.fit && !p.clash);
  assert.ok(p.top + p.h <= 690 || p.top >= 742, 'clear of the row: ' + p.top + '…' + (p.top + p.h));
  // without o.free the V1 / V2 placement is unchanged
  const q = V.genPlace(Object.assign({}, o, { free: false }));
  assert.strictEqual(typeof q.top, 'number');
});
