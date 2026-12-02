/* V4 AI tactics suite (docs/V4-combat.md §8.5): scripted two-dice positions. Normal and Hard must pass every one,
 * Easy at least half. p1 is to move in every position; Kings stand away from the action unless the case is about them. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, A = BC.ai;

function mk(p1, p2, o) {
  o = o || {};
  const s = E.newMatch({ tier: 'v4', board: 'sekigahara8', mode: 'ai', seed: o.seed || 5, armies: { p1: 'tokugawa', p2: 'maurya' },
    ai: { p1: 'veteran', p2: 'veteran' }, human: [], clock: { ms: 300000 }, elixirStart: o.elixir || { p1: 0, p2: 0 }, setup: { p1, p2 } });
  if (o.wp) { s.players.p1.wp = o.wp[0]; s.players.p2.wp = o.wp[1]; }
  return s;
}
const K = (sq, x) => Object.assign({ sq, cls: 'K', moved: true }, x || {});
const P = (sq, cls, x) => Object.assign({ sq, cls, moved: true }, x || {});
const isAtk = (a, from, to) => a.type === 'attack' && (from == null || a.from === from) && (to == null || a.to === to);
/** p2's best one-shot K.O. chance on p1's King after p1's action a (the reply the King must survive) */
function kingRisk(s, a) {
  const t = E.apply(s, Object.assign({}, a, { faces: [10, 10] }), { sim: true }).state;      // a quiet result for an attack
  if (t.over) return 0;
  const k = E.kingSq(t, 'p1');
  let worst = 0;
  E.legalActions(t, { cards: false, strikes: false, fate: false, skills: false, specials: true }).forEach(function (b) {
    if (b.type === 'attack' && b.to === k) worst = Math.max(worst, E.odds(t, b.from, b.to, { special: !!b.special }).ko);
  });
  return worst;
}

const CASES = [
  { name: 'takes a hanging Queen',
    s: () => mk([K('h1'), P('c3', 'N'), P('g2', 'P'), P('h2', 'P')], [K('a8'), P('d5', 'Q'), P('a7', 'P'), P('b7', 'P')]),
    ok: a => isAtk(a, null, 'd5') },
  { name: 'takes a free K.O. (1 ❤ Rook, undefended)',
    s: () => mk([K('h1'), P('d4', 'Q'), P('g2', 'P'), P('h2', 'P')], [K('a8'), P('b8', 'B'), P('f6', 'R', { hp: 1 }), P('a7', 'P'), P('b7', 'P')]),
    ok: a => isAtk(a, 'd4', 'f6') },
  { name: 'finishes a 1 ❤ Rook instead of hitting a full Knight (focus fire)',
    s: () => mk([K('h1'), P('a4', 'R'), P('f3', 'B'), P('g2', 'P'), P('h2', 'P')], [K('h8'), P('a7', 'R', { hp: 1 }), P('d5', 'N'), P('h7', 'P'), P('g7', 'P')]),
    ok: a => isAtk(a, null, 'a7') },
  { name: 'a Queen attacked by a Pawn acts (moves away or strikes the Pawn)',
    s: () => mk([K('a1'), P('d4', 'Q'), P('a2', 'P'), P('b2', 'P')], [K('h8'), P('e5', 'P'), P('f6', 'P'), P('h7', 'P'), P('g7', 'P')]),
    ok: a => a.from === 'd4' || isAtk(a, null, 'e5') },
  { name: 'a 1 ❤ King without armour steps out of a Rook’s line',
    s: () => mk([K('e1', { hp: 1, armour: false }), P('a2', 'P'), P('b2', 'P'), P('h1', 'R')], [K('h8'), P('e5', 'R'), P('h7', 'P'), P('g7', 'P')]),
    ok: (a, s) => kingRisk(s, a) < 0.2 },
  { name: 'a 2 ❤ King without armour escapes a Queen’s check',
    s: () => mk([K('e1', { hp: 2, armour: false }), P('a2', 'P'), P('b2', 'P'), P('a1', 'R')], [K('h8'), P('e4', 'Q'), P('h7', 'P'), P('g7', 'P'), P('d3', 'P')]),
    ok: (a, s) => kingRisk(s, a) < 0.35 },
  { name: 'spends a full bar on a K.O. shot at a Rook (special)',
    s: () => mk([K('a1'), P('c3', 'N'), P('a2', 'P'), P('b2', 'P')], [K('h8'), P('d5', 'R'), P('h7', 'P'), P('g7', 'P'), P('e6', 'P')], { elixir: { p1: 4, p2: 0 } }),
    ok: a => isAtk(a, 'c3', 'd5') && a.special === true },
  { name: 'trades a Knight for a defended Rook',
    s: () => mk([K('a1'), P('c3', 'N'), P('a2', 'P'), P('b2', 'P')], [K('h8'), P('d5', 'R'), P('e6', 'P'), P('h7', 'P'), P('g7', 'P')]),
    ok: a => isAtk(a, 'c3', 'd5') },
  { name: 'a Rook does not grab a Pawn the enemy Queen guards',
    s: () => mk([K('a1'), P('d1', 'R'), P('a2', 'P'), P('b2', 'P'), P('g2', 'P')], [K('h8'), P('d6', 'P'), P('b8', 'Q'), P('h7', 'P'), P('g7', 'P')]),
    ok: a => !isAtk(a, 'd1', 'd6') },
  { name: 'a Knight attacked by the Queen is saved',
    s: () => mk([K('a1'), P('c3', 'N'), P('a2', 'P'), P('b2', 'P')], [K('h8'), P('c7', 'Q'), P('h7', 'P'), P('g7', 'P')]),
    ok: a => a.from === 'c3' },
  { name: 'kills a 1 ❤ King without armour (regicide)',
    s: () => mk([K('a1'), P('e1', 'R'), P('a2', 'P'), P('b2', 'P')], [K('e8', { hp: 1, armour: false }), P('a7', 'P'), P('b7', 'P'), P('h5', 'Q')]),
    ok: a => isAtk(a, 'e1', 'e8') },
  { name: 'leading by 7 with 8 s left: no thin Queen shot that can lose her',
    s: () => mk([K('h1'), P('d4', 'Q'), P('g2', 'P'), P('h2', 'P')], [K('a8'), P('g7', 'R'), P('e8', 'N'), P('a7', 'P'), P('b7', 'P')], { wp: [7, 0] }),
    o: { timeLeftMs: 8000 }, ok: a => !isAtk(a, 'd4') },
  { name: 'trailing by 4 with 8 s left: attacks',
    s: () => mk([K('a1'), P('c3', 'N'), P('a2', 'P'), P('b2', 'P')], [K('h8'), P('d5', 'B'), P('c6', 'P'), P('h7', 'P'), P('g7', 'P')], { wp: [0, 4] }),
    o: { timeLeftMs: 8000 }, ok: a => a.type === 'attack' }
];

test('ai tactics: the suite has at least 12 scripted v4 positions, all on the V4 search', () => {
  assert.ok(CASES.length >= 12);
  CASES.forEach(function (c) { const s = c.s(); assert.equal(s.cfg.tier, 'v4'); assert.ok(A._v4.K4.simple(s), c.name); });
});
for (const level of ['veteran', 'warlord']) {
  test('ai tactics: ' + level + ' passes every position', () => {
    CASES.forEach(function (c) {
      const s = c.s(), r = A.plan(s, level, null, Object.assign({ deterministic: true }, c.o || {}));
      assert.ok(r.v4, c.name + ': decided by the V4 search');
      assert.ok(c.ok(r.action, s), level + ' — ' + c.name + ': chose ' + JSON.stringify(r.action));
    });
  });
}
test('ai tactics: Easy passes at least half', () => {
  let pass = 0;
  CASES.forEach(function (c) { const s = c.s(); if (c.ok(A.plan(s, 'rookie', null, Object.assign({}, c.o || {})).action, s)) pass++; });
  assert.ok(pass * 2 >= CASES.length, 'Easy passed ' + pass + ' / ' + CASES.length);
});
