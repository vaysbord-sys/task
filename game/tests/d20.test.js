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
