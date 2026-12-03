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

/* V4 (docs/V4-combat.md §3.2) + V41 (owner N4) + V5 (owner: "spin both dice half a second longer"): two dice, each a PURE
   pose of time — the attacker die lands at 1050 ms; the defender die (thrown at 1100) takes 900 ms with a longer teeter (it
   decides). Each tumble is +250 ms over V41. Faces stay an input. The tumble is a free spin about a random 3D axis. */
test('V53 timing2 (THE timing table, BC.timing.NORMAL.dice, back to the V5 pace): att fly 110 · tumble 740 · teeter 120 · tip 80 → land 1050; def fly 100 · tumble 590 · teeter 150 · tip 60 → 900; Fast ×0.5', () => {
  const a = D.timing2('att', 1), d = D.timing2('def', 1);
  assert.deepEqual([a.fly, a.tumble, a.teeter, a.tip, a.land], [110, 740, 120, 80, 1050]);
  assert.deepEqual([d.fly, d.tumble, d.teeter, d.tip, d.land], [100, 590, 150, 60, 900]);
  assert.ok(d.teeter > a.teeter, 'the second die teeters longer');
  assert.equal(D.timing2('att', 0.5).land, 525);
  assert.equal(D.timing2('def', 0.5).land, 450);
  assert.equal(D.timing2('att', 1, true).land, 400, 'reduced motion: one 400 ms snap');
});

test('V53 timing2 extra: −250 (rerollCut) lands a rerolled first throw 250 ms early (800 / 650); the joint re-tumble (−400) lands in 500 ms; rm ignores it', () => {
  assert.equal(D.timing2('att', 1, false, -250).land, 800);
  assert.equal(D.timing2('def', 1, false, -250).land, 650);
  assert.equal(D.timing2('def', 1, false, -400).land, 500);
  assert.equal(D.timing2('def', 0.5, false, -400).land, 250);
  assert.equal(D.timing2('def', 1, true, -400).land, 400);
  const P = D.plan2({ face: 7, seed: 99, role: 'def', extra: -400 });
  assert.equal(P.tm.land, 500); assert.equal(D.poseAt(P, P.tm.total).phase, 'settled');
  assert.ok(P.path.length >= 3, 'still a walk over adjacent faces');
});

test('V41 plan2/poseAt: phases fly→tumble→teeter→tip→settle→settled, ends exactly on the face, pure; walk adjacent (reduced-motion fade)', () => {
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
    assert.equal(end.phase, 'settled'); assert.equal(end.ty, 0); assert.equal(end.sx, 1); assert.equal(end.blur, 0);
    assert.deepEqual(D.poseAt(P, 377), D.poseAt(P, 377), 'pure');
  }
  const A = D.plan2({ face: 13, seed: 5, role: 'att' });
  assert.ok(A.contacts.length >= 3);
  const sq = D.poseAt(A, A.contacts[0] + 25);
  assert.ok(sq.sy < 0.95 && sq.sx > 1, 'squash on landing');
});

test('V41 N4: a random 3D tumble — the axis differs between throws, the die is blurred and far from its rest pose mid-air, at rest only at the end', () => {
  const qd = (a, b) => 1 - Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);     // 0 = same orientation
  const axes = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const P = D.plan2({ face: 7, seed: seed * 104729, role: 'att' });
    axes.add(P.axis.map(x => x.toFixed(2)).join(','));
    assert.ok(Math.abs(P.turns) >= 3 * 2 * Math.PI, 'at least 3 turns');
    const rest = D.poseAt(P, P.tm.total).q;
    const mid = D.poseAt(P, P.tm.fly + P.tm.tumble * 0.4);
    assert.ok(mid.blur > 0.5, 'motion blur mid-air');
    // early in the tumble the orientation keeps changing fast (no readable face): poses 20 ms apart differ clearly
    const a1 = D.poseAt(P, 150).q, a2 = D.poseAt(P, 170).q;
    assert.ok(qd(a1, a2) > 1e-3, 'spinning fast at t=150 (seed ' + seed + ')');
    assert.ok(qd(D.poseAt(P, P.tm.land).q, rest) < 0.02, 'lands on the face');
  }
  assert.ok(axes.size >= 25, 'a different spin axis nearly every throw: ' + axes.size);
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
