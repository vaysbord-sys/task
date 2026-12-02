/* d20.js (docs/V3.md §3.3, A5): the face walk is adjacent-only, ends on a neighbour of the result (the teeter face),
   and its face changes slow down: t_i = 2200·(i/14)². Purely cosmetic: the result face is an input. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const D = require('../js/d20.js').d20;

test('20 faces numbered 1..20, each with 3 neighbours; opposite faces sum to 21', () => {
  assert.deepStrictEqual(D.FACES.slice().sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1));
  for (let f = 1; f <= 20; f++) {
    const nb = D.neighbours(f);
    assert.strictEqual(nb.length, 3, 'face ' + f);
    nb.forEach((n) => { assert.ok(D.neighbours(n).indexOf(f) >= 0, 'symmetric ' + f + '-' + n); assert.notStrictEqual(n, 21 - f); });
  }
});

test('plan(): 14 tumbles over adjacent faces, last tumble = teeter face (a neighbour), lands on the face', () => {
  for (let seed = 1; seed <= 60; seed++) for (let face = 1; face <= 20; face++) {
    const P = D.plan(face, seed * 7919);
    assert.strictEqual(P.length, 16);
    assert.strictEqual(P[P.length - 1].face, face);
    assert.strictEqual(P[P.length - 1].phase, 'land');
    const teeter = P[P.length - 2];
    assert.strictEqual(teeter.phase, 'teeter');
    assert.ok(D.neighbours(face).indexOf(teeter.face) >= 0, 'teeter is a neighbour');
    for (let i = 1; i < P.length; i++) assert.ok(D.neighbours(P[i - 1].face).indexOf(P[i].face) >= 0, 'adjacent step ' + i);
  }
});

test('timing: face changes at 2200·(i/14)², intervals strictly grow (fast → slower → slower), Fast = ×0.6', () => {
  const P = D.plan(13, 99);
  for (let i = 0; i <= 14; i++) assert.ok(Math.abs(P[i].t - 2200 * Math.pow(i / 14, 2)) <= 1);
  for (let i = 2; i <= 14; i++) assert.ok(P[i].t - P[i - 1].t > P[i - 1].t - P[i - 2].t);
  assert.strictEqual(P[15].t, 2200 + 450 + 260);
  const t = D.timing(1), f = D.timing(0.6);
  assert.strictEqual(t.total, 3070);
  assert.ok(Math.abs(f.total - 3070 * 0.6) <= 3);
});

test('teeterFor picks the neighbour whose zone differs most from the result zone', () => {
  const zones = [];
  for (let f = 1; f <= 20; f++) zones.push(f === 1 ? 'miss' : f === 20 ? 'crit' : f <= 4 ? 'miss' : f <= 6 ? 'clash' : 'hit');
  const R = { miss: 0, clash: 1, hit: 2, crit: 3 };
  for (let face = 1; face <= 20; face++) {
    const t = D.teeterFor(face, zones, 5), nb = D.neighbours(face);
    const best = Math.max.apply(null, nb.map((n) => Math.abs(R[zones[n - 1]] - R[zones[face - 1]])));
    assert.strictEqual(Math.abs(R[zones[t - 1]] - R[zones[face - 1]]), best, 'face ' + face);
  }
  assert.deepStrictEqual(D.plan(7, 3, { zones }), D.plan(7, 3, { zones }), 'deterministic');
});

/* V4 (docs/V4-combat.md §3.2): two dice, each a PURE pose of time. The attacker die lands at 1200 ms; the defender die
   (thrown at 1350) takes 1200 ms with a longer teeter (it decides). Faces stay an input. */
test('V4 timing2: att fly 150 · tumble 700 (7 faces) · teeter 200 · tip 150 → land 1200; def tumble 650 (6) · teeter 300 · tip 100 → 1200; Fast ×0.5', () => {
  const a = D.timing2('att', 1), d = D.timing2('def', 1);
  assert.deepEqual([a.fly, a.tumble, a.teeter, a.tip, a.n, a.land], [150, 700, 200, 150, 7, 1200]);
  assert.deepEqual([d.fly, d.tumble, d.teeter, d.tip, d.n, d.land], [150, 650, 300, 100, 6, 1200]);
  assert.ok(d.teeter > a.teeter, 'the second die teeters longer');
  assert.equal(D.timing2('att', 0.5).land, 600);
  assert.equal(D.timing2('att', 1, true).land, 400, 'reduced motion: 4 faces × 100 ms');
});

test('V4 plan2/poseAt: adjacent walk ending on the teeter face, face changes at 150 + 700·(i/7)^1.7, phases fly→tumble→teeter→tip→settle→settled, ends on the face', () => {
  for (let seed = 1; seed <= 40; seed++) for (const role of ['att', 'def']) {
    const face = 1 + (seed * 7) % 20;
    const P = D.plan2({ face, seed: seed * 7919, role, size: 64 });
    assert.equal(P.path[P.path.length - 1], P.teeter);
    assert.ok(D.neighbours(face).indexOf(P.teeter) >= 0);
    for (let i = 1; i < P.path.length; i++) assert.ok(D.neighbours(P.path[i - 1]).indexOf(P.path[i]) >= 0);
    const seen = [];
    for (let t = 0; t <= P.tm.total; t += 5) { const ph = D.poseAt(P, t).phase; if (seen[seen.length - 1] !== ph) seen.push(ph); }
    assert.deepEqual(seen, ['fly', 'tumble', 'teeter', 'tip', 'settle', 'settled'], role + ' ' + seed);
    const end = D.poseAt(P, P.tm.total);
    assert.equal(end.phase, 'settled'); assert.equal(end.ty, 0); assert.equal(end.sx, 1);
    assert.deepEqual(D.poseAt(P, 777), D.poseAt(P, 777), 'pure');
  }
  const A = D.plan2({ face: 13, seed: 5, role: 'att' });
  for (let i = 0; i <= 7; i++) assert.ok(Math.abs(A.times[i] - (150 + 700 * Math.pow(i / 7, 1.7))) <= 1);
  // at least 2 hops (ground contacts after the throw lands) and squash at contact
  assert.ok(A.contacts.length >= 3);
  const sq = D.poseAt(A, A.contacts[0] + 25);
  assert.ok(sq.sy < 0.95 && sq.sx > 1, 'squash on landing');
});

test('V4 teeterFor understands the result kinds (ko / wound / none / backfire): it rocks between two different colours when it can', () => {
  const zones = []; for (let f = 1; f <= 20; f++) zones.push(f <= 7 ? 'ko' : f <= 12 ? 'wound' : f <= 18 ? 'none' : 'backfire');
  const R = { ko: 3, wound: 2, none: 0, backfire: -1 };
  for (let face = 1; face <= 20; face++) {
    const t = D.teeterFor(face, zones, 9), nb = D.neighbours(face);
    const best = Math.max.apply(null, nb.map(n => Math.abs(R[zones[n - 1]] - R[zones[face - 1]])));
    assert.equal(Math.abs(R[zones[t - 1]] - R[zones[face - 1]]), best);
  }
});
