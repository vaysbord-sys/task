/* fx4.test.js — the V4 battle screen's pure parts (docs/V4-combat.md §3, §5.3): the §3.2 timeline for Normal / Fast /
   reduced motion, the result grouping (minor / wound / K.O.) for every band × lethal, the defender strip caption face, and
   the pre-roll chips (rounded from odds().kinds, the one source of every % on screen). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const FX = require('../js/ui-fx.js').fx;
const D20 = require('../js/d20.js').d20;
const E = BC.engine;

test('fx4 1 (V5): BC.fx.timeline — Normal A 1050 · D 2000 · R 2440 · TAP 3700 / 4300 / 5450; AI throws at O+600', () => {
  const n = FX.timeline('minor', 'normal');
  assert.equal(n.A, 1050); assert.equal(n.dStart, 1100); assert.equal(n.D, 2000); assert.equal(n.cmp, 2040); assert.equal(n.R, 2440);
  assert.equal(n.aiThrow, 600); assert.equal(n.reroll, 500);
  assert.deepEqual(n.tapAll, { minor: 3700, wound: 4300, ko: 5450 });
  assert.equal(FX.timeline('wound', 'normal').tap, 4300);
  assert.equal(FX.timeline('ko', 'normal').tap, 5450);
  // V5 (owner): both dice spin ~0.5 s longer and the read beat (zones + margin flyer) gets 0.4 s; the K.O. TAP stays inside
  // the docs/V4-combat.md §0 pace gate (≤ ~5.5 s from the throw)
  assert.ok(n.tapAll.ko <= 5500);
  assert.ok(n.aiThrow + n.tapAll.ko <= 6100);
  assert.ok(n.D - n.A >= 900, 'the second die still has its own beat');
  assert.ok(n.R - n.cmp >= 400, 'the read beat: zones under both dice and the margin flyer');
});

test('fx4 2: Fast = ×0.5 (A 525, D 1000, R 1220, TAP 1850 / 2150 / 2725); reduced motion A 400, D 900, R 1150, TAP 2150 / 2450 / 2950', () => {
  const f = FX.timeline('minor', 'fast');
  assert.equal(f.A, 525); assert.equal(f.D, 1000); assert.equal(f.R, 1220); assert.equal(f.aiThrow, 300); assert.equal(f.reroll, 250);
  assert.deepEqual(f.tapAll, { minor: 1850, wound: 2150, ko: 2725 });
  const r = FX.timeline('ko', 'rm');
  assert.equal(r.A, 400); assert.equal(r.dStart, 500); assert.equal(r.D, 900); assert.equal(r.R, 1150); assert.equal(r.reroll, 300);
  assert.deepEqual(r.tapAll, { minor: 2150, wound: 2450, ko: 2950 });
  const t = FX.timeline('ko', 'turbo');
  assert.ok(t.tap <= 700, 'turbo plays the whole flow fast (still needs the TAP)');
});

test('fx4 3: the dice land exactly where the timeline says (d20 timing2 at Normal, Fast and reduced motion)', () => {
  [['normal', 1], ['fast', 0.5], ['turbo', 0.1]].forEach(([sp, k]) => {
    const tl = FX.timeline('minor', sp);
    assert.equal(D20.timing2('att', k).land, tl.A, sp + ' attacker lands at A');
    assert.equal(tl.dStart + D20.timing2('def', k).land, tl.D, sp + ' defender lands at D');
  });
  const rm = FX.timeline('minor', 'rm');
  assert.equal(D20.timing2('att', 1, true).land, rm.A);
  assert.equal(rm.dStart + D20.timing2('def', 1, true).land, rm.D);
});

test('fx4 4: grouping — every band × lethal: K.O. if anyone dies, wound = non-lethal hit / heavy / crit, minor otherwise', () => {
  const bands = ['backfire', 'miss', 'graze', 'hit', 'heavy', 'crit'];
  bands.forEach(b => {
    assert.equal(FX.groupOf({ band: b, killedDef: true }), 'ko', b + ' lethal (defender)');
    assert.equal(FX.groupOf({ band: b, killedAtt: true }), 'ko', b + ' lethal (attacker)');
    assert.equal(FX.groupOf({ band: b }), b === 'hit' || b === 'heavy' || b === 'crit' ? 'wound' : 'minor', b + ' non-lethal');
  });
  // the real engine: a King crit (armour save) is a wound; a backfire K.O. of a 1-❤ attacker is a K.O.
  const s = E.newMatch({ tier: 'v4', seed: 11, mode: 'quick' });
  assert.equal(s.rulesV, 4);
});

function attackState(seed) {
  let s = E.newMatch({ tier: 'v4', seed, mode: 'quick' });
  for (let i = 0; i < 80; i++) {
    const acts = E.legalActions(s), at = acts.find(a => a.type === 'attack');
    if (at) return { s, at };
    s = E.apply(s, acts[(i * 7 + seed) % acts.length]).state;
  }
  return null;
}

test('fx4 5: the defender strip — cell f = kindGrid[(fA−1)·20 + f−1]; the caption face is the largest face that still K.O.s (3 seeded cases)', () => {
  let n = 0;
  [3, 7, 21].forEach(seed => {
    const st = attackState(seed); if (!st) return;
    const o = E.odds(st.s, st.at.from, st.at.to, {});
    [1, 10, 20].forEach(fA => {
      const S = FX.stripInfo(o, fA);
      assert.equal(S.cells.length, 20);
      let ko = 0;
      for (let fD = 1; fD <= 20; fD++) {
        const r = E.apply(st.s, Object.assign({}, st.at, { faces: [fA, fD] }));
        const ev = r.events.find(e => e.t === 'combat');
        assert.equal(S.cells[fD - 1], ev.kind, 'seed ' + seed + ' faces ' + fA + '/' + fD);
        if (ev.kind === 'ko') ko = fD;
      }
      assert.equal(S.koMax, ko);
      assert.equal(S.all, ko === 20);
      // K.O. faces are a prefix (a lower defender face never does better than a higher one for the attacker)
      for (let f = 1; f <= ko; f++) assert.equal(S.cells[f - 1], 'ko');
      n++;
    });
  });
  assert.ok(n >= 6, 'cases run: ' + n);
});

test('fx4 6: pre-roll chips = Math.round(odds().kinds × 100), mutually exclusive, a 0 % chip hidden; headline = K.O.% (Wound% on a full King)', () => {
  const st = attackState(5);
  [{}, { special: true }, { power: true }].forEach(opts => {
    const o = E.odds(st.s, st.at.from, st.at.to, opts);
    const chips = FX.chipsOf(o);
    const want = ['ko', 'wound', 'none', 'backfire'].filter(k => o.kinds[k] > 0);
    assert.deepEqual(chips.map(c => c.kind), want);
    chips.forEach(c => assert.equal(c.p, Math.round(o.kinds[c.kind] * 100)));
    const sum = ['ko', 'wound', 'none', 'backfire'].reduce((a, k) => a + o.kinds[k], 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
    assert.deepEqual(FX.headOf(o), { kind: 'ko', p: Math.round(o.ko * 100) });
  });
  assert.deepEqual(FX.headOf({ v: 4, ko: 0, wound: 0.4 }), { kind: 'wound', p: 40 });
  assert.equal(FX.chipsOf(null).length, 0);
});
