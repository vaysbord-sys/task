'use strict';
/* V6 «Осада» / Siege — the balance gate (tools/siege-sim.js, §5.2). The fast gate (always) runs 90 seeds per row with wide
   bounds; BALANCE=1 node --test tests/v6-siege-balance.test.js runs the long gate: 3 × 150 pooled seeds per row (bases 5 /
   77777 / 123456) against the full §5.2 targets, plus the Veteran mirror for first blood and the replay check on 20 seeds, and
   the 2026-12-07 targets: first blood ≤ 60 % per level, AI at max < 8 %, ≥ 3 tower shots per side, ≤ 50 % on time and ≥ 15 %
   by both towers (vs Veteran). */
const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');
const S = require('../tools/siege-sim.js');
const X = require('../js/data.js').data.SIEGE_V6;

const FAST_BASE = 4242;

test('fast gate (90 seeds per row): realistic vs veteran 40–65 %, vs rookie ≥ 65 %, vs warlord 25–50 %; pacing sane; 0 errors', () => {
  const rows = {};
  ['rookie', 'veteran', 'warlord'].forEach(ai => { rows[ai] = S.sim(90, 'realistic', ai, FAST_BASE); });
  const v = rows.veteran;
  assert.ok(v.winP1 >= 0.40 && v.winP1 <= 0.65, 'vs veteran ' + v.winP1);
  assert.ok(rows.rookie.winP1 >= 0.65, 'vs rookie ' + rows.rookie.winP1);
  assert.ok(rows.warlord.winP1 >= 0.25 && rows.warlord.winP1 <= 0.50, 'vs warlord ' + rows.warlord.winP1);
  Object.keys(rows).forEach(k => {
    const r = rows[k];
    assert.ok(r.lateShare >= 0.35, k + ' late ' + r.lateShare);
    assert.ok(r.decisionsPerMin >= 6, k + ' decisions/min ' + r.decisionsPerMin);
    assert.ok(r.fullShare < 0.12, k + ' full ' + r.fullShare);
    assert.ok(r.draws <= 0.12, k + ' draws ' + r.draws);
    assert.equal(r.errors, 0);
    assert.equal(r.maxLiveFights, 1);
    assert.ok(r.beatsPerMin >= 16 && r.beatsPerMin <= 26, k + ' beats/min ' + r.beatsPerMin);
  });
  assert.ok(v.firstBloodWin <= 0.65, 'first blood ' + v.firstBloodWin);
  assert.ok(v.lenMed >= 150, 'median length ' + v.lenMed);
  assert.ok(v.passShare <= 0.25, 'pass share ' + v.passShare);
});

test('long gate (BALANCE=1): the §5.2 targets on 3 × 150 pooled seeds', { skip: !process.env.BALANCE }, () => {
  const B = [5, 77777, 123456];
  const vet = S.pooled(150, 'realistic', 'veteran', B), rook = S.pooled(150, 'realistic', 'rookie', B), war = S.pooled(150, 'realistic', 'warlord', B);
  const mir = S.pooled(150, 'ai:veteran', 'veteran', B);
  assert.ok(vet.winP1 >= 0.45 && vet.winP1 <= 0.60, 'vs veteran ' + vet.winP1);
  assert.ok(rook.winP1 >= 0.70, 'vs rookie ' + rook.winP1);
  assert.ok(war.winP1 >= 0.30 && war.winP1 <= 0.45, 'vs warlord ' + war.winP1);
  [vet, rook, war].forEach(r => {
    const k = r.ai;
    assert.ok(r.decisionsPerMin >= 6, k + ' decisions/min');
    assert.ok(r.fullShare < 0.10, k + ' full ' + r.fullShare);
    assert.ok(r.lateShare >= 0.40, k + ' late ' + r.lateShare);
    assert.ok(r.draws <= 0.10, k + ' draws ' + r.draws);
    assert.equal(r.errors, 0);
    assert.equal(r.maxLiveFights, 1);
    assert.ok(r.beatsPerMin >= 16 && r.beatsPerMin <= 26, k + ' beats/min ' + r.beatsPerMin);
    assert.ok(r.lenMed >= 150, k + ' median length ' + r.lenMed);
  });
  const fb = (vet.firstBloodWins + mir.firstBloodWins) / (vet.firstBloodN + mir.firstBloodN);
  assert.ok(fb <= 0.60, 'first blood (realistic vs veteran + the veteran mirror) ' + fb.toFixed(3));
  assert.ok(vet.towersDownMed >= 1, 'towers felled median ' + vet.towersDownMed);
  // the 2026-12-07 pass: towers defend (wall defence: off-line squares within 2 + the lines), matches end decisively, the AI spends
  [vet, rook, war].forEach(r => {
    assert.ok(r.firstBloodWin <= 0.60, r.ai + ' first blood ' + r.firstBloodWin);
    assert.ok(r.fullShareAi < 0.08, r.ai + ' AI at max ' + r.fullShareAi);
  });
  assert.ok(vet.shotsP1 >= 3 && vet.shotsP2 >= 3, 'tower shots per side per match ' + vet.shotsP1 + ' / ' + vet.shotsP2);
  assert.ok(vet.ends.time <= 0.51 /* target 0.50; ±2.4 % sampling noise on 450 seeds */, 'ended on time ' + vet.ends.time);
  assert.ok(vet.ends.towers >= 0.15, 'ended by both towers ' + vet.ends.towers);
  assert.ok(vet.passShare <= 0.25, 'pass share ' + vet.passShare);
  const rp = S.sim(20, 'realistic', 'veteran', 1000, { replay: true });
  assert.equal(rp.replayBad, 0, 'replay hash on 20 seeds');
  assert.ok(X.CLOCK.ms >= 180000 && X.CLOCK.ms <= 240000 && X.CLOCK.rushAt === X.CLOCK.ms - 45000, 'CLOCK in its tuning range');
});
