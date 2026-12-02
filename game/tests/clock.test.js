/* clock.test.js — V3 §2.5–2.6 (owner point 24): material points, the 5-minute end (timeUp), the King's Duel, draws,
 * the headless round cap, no crowns in v3, regicide still instant. The UI owns wall time; the engine is pure. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function v3(p1, p2, extra) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v3', seed: 21, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
const hitFace = (s, a, b) => E.odds(s, a, b).faces.hit[0];

test('T/1: v3 kill credits MATERIAL — pawn 1, queen 9, promoted pawn 9, no star bonus', () => {
  assert.deepEqual(D.MATERIAL, { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 });
  assert.equal(D.DUEL_PRIZE, 5); assert.equal(D.MATCH_MS, 300000); assert.equal(D.ROUND_CAP_V3, 60);
  let s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'Q' }], [{ sq: 'h8', cls: 'K' }, { sq: 'd5', cls: 'P', stars: 2 }, { sq: 'd7', cls: 'Q' }]);
  let r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: 20 });
  assert.equal(r.state.players.p1.wp, 1, 'a 2-star pawn is still 1');
  const d = r.events.find(e => e.t === 'death');
  assert.equal(d.pts, 1);
  assert.deepEqual(E.material(r.state, 'p1').list.map(x => [x.cls, x.pts]), [['P', 1]]);
  s = E.clone(r.state); s.turn = 'p1';
  r = E.apply(s, { type: 'attack', from: 'd5', to: 'd7', face: 20 });
  assert.equal(r.state.players.p1.wp, 10, '+ queen 9');
  // a promoted pawn counts as what it became
  let p = v3([{ sq: 'e1', cls: 'K' }, { sq: 'a7', cls: 'P', moved: true }], [{ sq: 'h8', cls: 'K' }, { sq: 'b6', cls: 'R' }]);
  p = E.apply(p, { type: 'move', from: 'a7', to: 'a8' }).state;
  assert.equal(at(p, 'a8').cls, 'Q'); assert.equal(at(p, 'a8').promoted, 'Q');
  p = E.clone(p); p.board[ix(p, 'b6')] = null; p.board[ix(p, 'a7')] = Object.assign(E.clone(p).board[ix(p, 'h8')], { id: 'p2-r', cls: 'R', armour: false, hp: 3, maxHp: 3 });
  const q = E.apply(p, { type: 'attack', from: 'a7', to: 'a8', face: 20 });
  assert.equal(q.state.players.p2.wp, 9);
  assert.equal(E.material(q.state, 'p2').list[0].promoted, true);
});

test('T/2: timeUp with seeded faces → events timeUp, duel, win; totals = material + 5', () => {
  let s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'R' }], [{ sq: 'e8', cls: 'K' }, { sq: 'd6', cls: 'N' }]);
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', face: 20 }).state;      // p1 +3
  const r = E.apply(s, { type: 'timeUp', duel: [3, 15] });                       // p2 King wins the duel (3+3 vs 15+3)
  const kinds = r.events.map(e => e.t);
  assert.ok(kinds.indexOf('timeUp') >= 0 && kinds.indexOf('duel') > kinds.indexOf('timeUp') && kinds.indexOf('win') > kinds.indexOf('duel'), kinds.join(','));
  const tu = r.events.find(e => e.t === 'timeUp'), du = r.events.find(e => e.t === 'duel');
  assert.deepEqual(tu.material, { p1: 3, p2: 0 });
  assert.equal(tu.captured.p1[0].cls, 'N'); assert.equal(tu.captured.p1[0].pts, 3);
  assert.equal(du.v3, true); assert.equal(du.winner, 'p2'); assert.equal(du.prize, 5);
  assert.deepEqual(du.rolls, [{ p1: 3, p2: 15 }]); assert.deepEqual(du.bonus, { p1: 3, p2: 3 });
  const o = r.state.over;
  assert.equal(o.reason, 'time'); assert.equal(o.winner, 'p2');
  assert.deepEqual(o.score, { p1: { material: 3, duel: 0, total: 3 }, p2: { material: 0, duel: 5, total: 5 } });
  assert.equal(o.duel.winner, 'p2'); assert.equal(o.captured.p1.length, 1);
  // a big lead holds
  const big = E.clone(s); big.players.p1.wp = 9; big.players.p1.captured.push({ cls: 'R', pts: 5, wp: 5, stars: 0 }, { cls: 'P', pts: 1, wp: 1, stars: 0 });
  assert.equal(E.apply(big, { type: 'timeUp', duel: [1, 20] }).state.over.winner, 'p1', '9 v 5');
  // seeded faces without a script: deterministic
  assert.deepEqual(E.apply(s, { type: 'timeUp' }).state.over, E.apply(s, { type: 'timeUp' }).state.over);
});

test('T/3: a duel tie (CLASH) re-rolls until there is a winner', () => {
  const s = v3([{ sq: 'e1', cls: 'K' }], [{ sq: 'e8', cls: 'K', hp: 2, armour: false }]);   // bonus 3 v 2
  const r = E.apply(s, { type: 'timeUp', duel: [9, 10, 4, 5, 12, 2] });
  const du = r.events.find(e => e.t === 'duel');
  assert.deepEqual(du.rolls, [{ p1: 9, p2: 10 }, { p1: 4, p2: 5 }, { p1: 12, p2: 2 }]);
  assert.equal(du.winner, 'p1'); assert.deepEqual(du.bonus, { p1: 3, p2: 2 });
  // stars count (a 3-star Legend King also has a 4th heart)
  assert.deepEqual(E.duelOdds(v3([{ sq: 'e1', cls: 'K', stars: 2 }], [{ sq: 'e8', cls: 'K' }])).bonus, { p1: 5, p2: 3 });
  assert.deepEqual(E.duelOdds(v3([{ sq: 'e1', cls: 'K', stars: 3 }], [{ sq: 'e8', cls: 'K' }])).bonus, { p1: 7, p2: 3 });
});

test('T/4: draw when totals are equal → winner null, draw true', () => {
  let s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }], [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P' }, { sq: 'a7', cls: 'P' }]);
  s = E.clone(s); s.players.p2.wp = 5; s.players.p2.captured.push({ cls: 'R', pts: 5, wp: 5, stars: 0 });
  const r = E.apply(s, { type: 'timeUp', duel: [18, 2] });                       // p1 0 + 5 = p2 5 + 0
  assert.equal(r.state.over.winner, null); assert.equal(r.state.over.draw, true);
  assert.deepEqual(E.isOver(r.state), { winner: null, reason: 'time', draw: true });
  const w = r.events.find(e => e.t === 'win');
  assert.equal(w.winner, null); assert.equal(w.draw, true);
  assert.equal(BC.ai.evaluate(r.state, 'p1'), 0, 'the AI scores a draw as 0');
});

test('T8/5: duelOdds sums to 1 and matches a brute-force count', () => {
  for (const [h1, s1, h2, s2] of [[3, 0, 3, 0], [3, 2, 1, 0], [1, 0, 3, 3], [2, 1, 2, 2]]) {
    const s = v3([{ sq: 'e1', cls: 'K', hp: h1, stars: s1, armour: h1 === 3 }], [{ sq: 'e8', cls: 'K', hp: h2, stars: s2, armour: h2 === 3 }]);
    const o = E.duelOdds(s), b1 = h1 + s1, b2 = h2 + s2;
    let w1 = 0, w2 = 0;
    for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) { if (a + b1 > b + b2) w1++; else if (a + b1 < b + b2) w2++; }
    assert.ok(Math.abs(o.p1 + o.p2 - 1) < 1e-12);
    assert.equal(o.p1, w1 / (w1 + w2)); assert.deepEqual(o.bonus, { p1: b1, p2: b2 });
    assert.equal(Math.round(o.p1 * 100) + Math.round(o.p2 * 100), 100, 'the plates sum to 100');
  }
});

test('T/6: timeUp throws without cfg.clock or when the match is over', () => {
  const noClock = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 1 });
  assert.throws(() => E.apply(noClock, { type: 'timeUp' }), /clock/);
  assert.throws(() => E.apply(E.newMatch(D.lessonCfg('move', 'tokugawa')), { type: 'timeUp' }), /clock/, 'lessons have no clock');
  const s = v3([{ sq: 'e1', cls: 'K' }], [{ sq: 'e8', cls: 'K' }]);
  const over = E.apply(s, { type: 'timeUp' }).state;
  assert.throws(() => E.apply(over, { type: 'timeUp' }), /over/);
});

test('T/7: round 61 in v3 ends by time (headless safety) through the same scoring path', () => {
  const s = E.clone(v3([{ sq: 'e1', cls: 'K' }], [{ sq: 'e8', cls: 'K' }]));
  s.round = D.ROUND_CAP_V3; s.turn = 'p2';
  const r = E.apply(s, { type: 'move', from: 'e8', to: 'd8' });
  assert.equal(r.state.over.reason, 'time');
  assert.ok(r.events.some(e => e.t === 'timeUp') && r.events.some(e => e.t === 'duel' && e.v3));
  const early = E.clone(s); early.round = D.ROUND_CAP_V3 - 1;
  assert.equal(E.apply(early, { type: 'move', from: 'e8', to: 'd8' }).state.over, null);
});

test('T/8: no crown (wp target) win in v3 even at 30 points; legacy tiers keep it', () => {
  const s = E.clone(v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'Q' }], [{ sq: 'e8', cls: 'K' }, { sq: 'd5', cls: 'P' }]));
  s.players.p1.wp = 29;
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: 20 });
  assert.equal(r.state.players.p1.wp, 30); assert.equal(r.state.over, null);
  assert.equal(E.wpTarget(s), null); assert.equal(E.duskRound(s), null);
  const L = E.newMatch({ board: 'sekigahara8', tier: 'basic', seed: 1 });
  assert.equal(E.wpTarget(L), 10); assert.equal(E.duskRound(L), 24);
});

test('T6/9: regicide is still instant, with a material-only score for the results card', () => {
  let s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'Q' }, { sq: 'a2', cls: 'P' }], [{ sq: 'd5', cls: 'K', hp: 1, armour: false }, { sq: 'h7', cls: 'P' }]);
  s = E.clone(s); s.players.p1.wp = 3; s.players.p1.captured.push({ cls: 'N', pts: 3, wp: 3, stars: 0 });
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: hitFace(s, 'd4', 'd5') });
  assert.equal(r.state.over.reason, 'regicide'); assert.equal(r.state.over.winner, 'p1');
  assert.deepEqual(r.state.over.score, { p1: { material: 3, duel: 0, total: 3 }, p2: { material: 0, duel: 0, total: 0 } });
  assert.ok(Array.isArray(r.state.over.captured.p1));
  assert.ok(!r.events.some(e => e.t === 'timeUp'));
});

test('point 24 AI: evaluate\'s late-clock term follows the material lead; plans are deterministic with timeLeftMs', () => {
  const s = E.clone(v3([{ sq: 'e1', cls: 'K' }, { sq: 'a2', cls: 'P' }], [{ sq: 'e8', cls: 'K' }, { sq: 'h7', cls: 'P' }]));
  s.players.p1.wp = 6; s.players.p2.wp = 1;
  const early = BC.ai.evaluate(s, 'p1', null, { timeLeftMs: 200000 }), late = BC.ai.evaluate(s, 'p1', null, { timeLeftMs: 5000 });
  assert.ok(late - early > 0, 'leading: the late clock adds value (' + (late - early) + ')');
  assert.ok(BC.ai.evaluate(s, 'p2', null, { timeLeftMs: 5000 }) - BC.ai.evaluate(s, 'p2', null, { timeLeftMs: 200000 }) < 0, 'trailing: it costs');
  assert.equal(BC.ai.evaluate(s, 'p1', null, { timeLeftMs: null }), early, 'no clock = early');
  for (const lv of ['rookie', 'veteran', 'warlord']) {
    const full = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 77, clock: { ms: D.MATCH_MS } });
    assert.deepEqual(BC.ai.plan(full, lv, null, { timeLeftMs: 20000 }).action, BC.ai.plan(full, lv, null, { timeLeftMs: 20000 }).action);
  }
});
