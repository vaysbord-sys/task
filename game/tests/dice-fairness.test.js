/* dice-fairness.test.js — owner check (v5): the dice are fair and the shown odds are the real odds.
 * (1) RNG.d20 is uniform and the attacker / defender dice are independent; (2) real apply() over thousands of match
 * seeds lands on each band as often as odds() says. Deterministic seeds, so the test never flakes. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, RNG = BC.rng;

test('dice: d20 is uniform (chi² df=19 < 43.8, p=0.001) and the two dice of one battle are uncorrelated', () => {
  const N = 400000, c = new Array(21).fill(0);
  let sa = 0, sd = 0, sad = 0, saa = 0;
  for (let i = 0; i < N; i++) {
    const seed = RNG.hash32(i, 77, 3), ply = i % 300, a = RNG.d20(seed, ply, 0), d = RNG.d20(seed, ply, 1);
    c[a]++; sa += a; sd += d; sad += a * d; saa += a * a;
  }
  let chi = 0; for (let f = 1; f <= 20; f++) chi += (c[f] - N / 20) ** 2 / (N / 20);
  assert.ok(chi < 43.8, 'chi² ' + chi.toFixed(1));
  const corr = (sad / N - (sa / N) * (sd / N)) / (saa / N - (sa / N) ** 2);
  assert.ok(Math.abs(corr) < 0.01, 'corr ' + corr.toFixed(4));
});

test('dice: real attacks over 12,000 match seeds match odds() per band (|Δ| < 1.6 pp) and K.O. (|Δ| < 1.3 pp)', () => {
  const TGT = { P: 'e5', N: 'e6', Q: 'd5' };
  const duel = (a, d, seed) => {
    const p1 = [{ sq: 'd4', cls: a }, { sq: 'a1', cls: 'K' }], p2 = [{ sq: TGT[a], cls: d }, { sq: 'h8', cls: 'K' }];
    return E.newMatch({ board: 'sekigahara8', tier: 'v4', seed, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } });
  };
  for (const [a, d] of [['P', 'P'], ['N', 'P'], ['Q', 'P']]) {
    const o = E.odds(duel(a, d, 1), 'd4', TGT[a]), T = 12000, got = {};
    let ko = 0;
    for (let i = 0; i < T; i++) {
      const ev = E.apply(duel(a, d, RNG.hash32(i, 0xFA1, 9) || 1), { type: 'attack', from: 'd4', to: TGT[a] }).events.find(e => e.t === 'combat');
      got[ev.band] = (got[ev.band] || 0) + 1; if (ev.killedDef) ko++;
    }
    for (const k of Object.keys(o.p)) assert.ok(Math.abs((got[k] || 0) / T - o.p[k]) < 0.016, `${a}→${d} ${k}: shown ${o.p[k]} got ${(got[k] || 0) / T}`);
    assert.ok(Math.abs(ko / T - o.ko) < 0.013, `${a}→${d} K.O.: shown ${o.ko} got ${ko / T}`);
  }
});
