'use strict';
// BUILD_SPEC §12.1 balance.mc.test.js — GDD §8.2 S1–S4, N = 200,000 samples per metric/cell.
// Method: the real dice stream (rng.d20 keyed by seed/ply/k) feeds the real resolver (engine.resolveAttack).
// The resolver is deterministic in the face, so each (position, face) transition is resolved once by the engine and
// memoised; the 200k samples then walk those engine-resolved transitions. (Runs in well under a second.)
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, R = BC.rng;

const N = 200000;
const POS = { P: ['d4', 'e5'], N: ['d3', 'e5'], B: ['d4', 'e5'], R: ['e4', 'e5'], Q: ['d4', 'e5'], K: ['d4', 'e5'] };
const CLS = ['P', 'N', 'B', 'R', 'Q', 'K'];
const HIT = { P: [70, 70, 70, 65, 70, 60], N: [75, 75, 75, 70, 75, 65], B: [75, 75, 75, 70, 75, 65], R: [75, 75, 75, 70, 75, 65], K: [75, 75, 75, 70, 75, 65], Q: [80, 80, 80, 75, 80, 70] };
const KILL = { P: [80, 5, 5, 5, 5, 0], B: [85, 5, 5, 5, 5, 0], N: [85, 75, 75, 5, 75, 0], R: [85, 75, 75, 5, 75, 0], K: [85, 75, 75, 5, 75, 0], Q: [90, 80, 80, 5, 80, 0] };

function fixture(a, d, defX, attX) {
  const [from, to] = POS[a];
  return { s: E.newMatch({ board: 'sekigahara8', tier: 2, seed: 1, setup: { p1: [Object.assign({ sq: from, cls: a }, attX || {})], p2: [Object.assign({ sq: to, cls: d }, defX || {})] } }), from, to };
}
/** engine-resolved outcome for each face 1..20 */
function outcomes(f) {
  const out = [null];
  for (let face = 1; face <= 20; face++) {
    const r = E.resolveAttack(f.s, { type: 'attack', from: f.from, to: f.to }, face);
    const c = r.events.find(e => e.t === 'combat');
    out.push({ band: c.band, hit: c.band === 'hit' || c.band === 'cut', kill: c.killedDef, defDmg: c.dmgDef, state: r.state });
  }
  return out;
}
function sample(seed, i) { return R.d20(seed, i >>> 3, i & 7); }

test('S1: every cell of the §3.6 hit and kill tables within ±1 pt', () => {
  CLS.forEach((a, ai) => CLS.forEach((d, di) => {
    const o = outcomes(fixture(a, d));
    let hit = 0, kill = 0;
    const seed = 1000 + ai * 6 + di;
    for (let i = 0; i < N; i++) { const x = o[sample(seed, i)]; if (x.hit) hit++; if (x.kill) kill++; }
    const h = 100 * hit / N, k = 100 * kill / N;
    assert.ok(Math.abs(h - HIT[a][di]) <= 1, `${a}→${d} hit ${h.toFixed(2)} vs ${HIT[a][di]}`);
    assert.ok(Math.abs(k - KILL[a][di]) <= 1, `${a}→${d} kill ${k.toFixed(2)} vs ${KILL[a][di]}`);
    // the analytic odds() agree with the table exactly
    const f = fixture(a, d), od = E.odds(f.s, f.from, f.to);
    assert.equal(Math.round(od.hit * 100), HIT[a][di]);
    assert.equal(Math.round(od.kill * 100), KILL[a][di]);
  }));
});

test('S2: Pawn → fresh Queen, the Queen loses ≥1 heart 79–81% (exact 80)', () => {
  const o = outcomes(fixture('P', 'Q'));
  let n = 0;
  for (let i = 0; i < N; i++) if (o[sample(77, i)].defDmg >= 1) n++;
  const p = 100 * n / N;
  assert.ok(p >= 79 && p <= 81, 'S2 ' + p.toFixed(2));
  assert.equal(o.filter(x => x && x.defDmg >= 1).length, 16);
});

test('S3: attacks to slay a fresh King — pawns 3.6–4.6, knights 2.4–3.0, queens 2.2–2.8; one-roll regicide 0', () => {
  const BANDS = { P: [3.6, 4.6], N: [2.4, 3.0], Q: [2.2, 2.8] };
  for (const a of Object.keys(BANDS)) {
    const memo = {};
    const step = (hp, armour, face) => {     // engine transition of the King's (hp, armour) on one attack by a fresh attacker
      const key = hp + '|' + armour;
      if (!memo[key]) {
        const o = outcomes(fixture(a, 'K', { hp, armour }));
        memo[key] = o.map(x => x && (x.kill ? null : (() => { const k = x.state.board.find(p => p && p.cls === 'K'); return [k.hp, k.armour]; })()));
      }
      return memo[key][face];
    };
    for (let f = 1; f <= 20; f++) assert.notEqual(step(3, true, f), null, a + ': one-roll regicide on face ' + f);
    let total = 0;
    const seed = 500 + a.charCodeAt(0);
    let k = 0;
    for (let t = 0; t < N; t++) {
      let hp = 3, armour = true, n = 0;
      for (;;) {
        n++;
        const nx = step(hp, armour, R.d20(seed, k >>> 4, k & 15)); k++;
        if (!nx) break;
        hp = nx[0]; armour = nx[1];
      }
      total += n;
    }
    const mean = total / N;
    assert.ok(mean >= BANDS[a][0] && mean <= BANDS[a][1], `${a}: ${mean.toFixed(3)} attacks`);
  }
});

test('S4: Pawn → Pawn one-attack kill rises exactly +15 pts from 0★ to 3★', () => {
  const k0 = E.odds(fixture('P', 'P').s, 'd4', 'e5').kill, k3 = E.odds(fixture('P', 'P', {}, { stars: 3 }).s, 'd4', 'e5').kill;
  assert.equal(Math.round((k3 - k0) * 100), 15);
  const o0 = outcomes(fixture('P', 'P')), o3 = outcomes(fixture('P', 'P', {}, { stars: 3 }));
  let a = 0, b = 0;
  for (let i = 0; i < N; i++) { const f = sample(9, i); if (o0[f].kill) a++; if (o3[f].kill) b++; }
  assert.ok(Math.abs(100 * (b - a) / N - 15) <= 1, 'MC rise ' + (100 * (b - a) / N).toFixed(2));
});
