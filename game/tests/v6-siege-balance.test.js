'use strict';
/* «Осада» / Siege V7 — the balance gate (tools/siege-sim.js). The fast gate (always) runs 90 seeds per row with wide bounds;
   BALANCE=1 node --test tests/v6-siege-balance.test.js runs the long gate: 3 × 150 pooled seeds per row (bases 5 / 77777 /
   123456) against the V7 targets — realistic vs Veteran 45–55 %, vs Rookie ≥ 65 %, vs Warlord 25–45 %, the first-blood winner
   ≤ 60 % per level, ≤ 50 % of matches on time (the rest by a King kill), 0 errors, decisions / min reported, no losing capture
   by any automatic move, and the replay check on 20 seeds. */
const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');
const S = require('../tools/siege-sim.js');
const X = require('../js/data.js').data.SIEGE_V6;

const FAST_BASE = 4242;

function common(r, k, o) {
  assert.equal(r.errors, 0, k + ' errors');
  assert.equal(r.maxLiveFights, 1, k + ' live fights');
  assert.ok(r.decisionsPerMin >= 6, k + ' decisions/min ' + r.decisionsPerMin);
  assert.ok(r.fullShare < 0.12, k + ' player at max elixir ' + r.fullShare);
  assert.ok(r.draws <= 0.10, k + ' draws ' + r.draws);
  assert.ok(r.turnsPerMin >= 10 && r.turnsPerMin <= 18, k + ' turns/min ' + r.turnsPerMin);
  assert.ok(r.passShare <= 0.10, k + ' pass share ' + r.passShare);
  assert.ok(r.kingKillShare >= 0.5, k + ' King-kill share ' + r.kingKillShare);
  assert.ok(r.ends.time <= o.time, k + ' ended on time ' + r.ends.time);
  assert.ok(r.firstBloodWin <= o.fb, k + ' first-blood winner ' + r.firstBloodWin);
  assert.ok(r.lenMed >= o.len, k + ' median length ' + r.lenMed);
  ['p1', 'p2'].forEach(sd => assert.equal(r.chess[sd].badMade, 0, k + ' ' + sd + ' losing captures by the brain'));
  assert.ok(r.chess.p1.saveRate >= 0.6, k + ' Auto pilot save rate ' + r.chess.p1.saveRate);
  if (r.ai !== 'rookie') assert.ok(r.chess.p2.saveRate >= 0.45, k + ' AI save rate ' + r.chess.p2.saveRate);
  assert.ok(r.chess.p2.freeCaps + r.chess.p2.winCaps >= 1, k + ' AI winning / free captures per match');
}

test('fast gate (90 seeds per row): realistic vs veteran 40–62 %, vs rookie ≥ 62 %, vs warlord 25–55 %; King kills, chess, pacing; 0 errors', () => {
  const rows = {};
  ['rookie', 'veteran', 'warlord'].forEach(ai => { const r = S.sim(90, 'realistic', ai, FAST_BASE); r.ends = r.endsPct; rows[ai] = r; });
  assert.ok(rows.veteran.winP1 >= 0.40 && rows.veteran.winP1 <= 0.62, 'vs veteran ' + rows.veteran.winP1);
  assert.ok(rows.rookie.winP1 >= 0.62, 'vs rookie ' + rows.rookie.winP1);
  assert.ok(rows.warlord.winP1 >= 0.25 && rows.warlord.winP1 <= 0.55, 'vs warlord ' + rows.warlord.winP1);
  Object.keys(rows).forEach(k => common(rows[k], k, { time: 0.5, fb: 0.65, len: 85 }));
});

test('long gate (BALANCE=1): the V7 targets on 3 × 150 pooled seeds', { skip: !process.env.BALANCE }, () => {
  const B = [5, 77777, 123456];
  const vet = S.pooled(150, 'realistic', 'veteran', B), rook = S.pooled(150, 'realistic', 'rookie', B), war = S.pooled(150, 'realistic', 'warlord', B);
  assert.ok(vet.winP1 >= 0.45 && vet.winP1 <= 0.55, 'vs veteran ' + vet.winP1);
  assert.ok(rook.winP1 >= 0.65, 'vs rookie ' + rook.winP1);
  assert.ok(war.winP1 >= 0.25 && war.winP1 <= 0.45, 'vs warlord ' + war.winP1);
  [vet, rook, war].forEach(r => common(r, r.ai, { time: 0.50, fb: 0.60, len: 100 }));
  const rp = S.sim(20, 'realistic', 'veteran', 1000, { replay: true });
  assert.equal(rp.replayBad, 0, 'replay hash on 20 seeds');
  assert.ok(X.CLOCK.ms >= 180000 && X.CLOCK.ms <= 240000 && X.CLOCK.rushAt === X.CLOCK.ms - 45000, 'CLOCK in its tuning range');
  assert.equal(X.TURN.idleHintMs, 5000); assert.equal(X.TURN.maxMs, 20000); assert.equal(X.COST.R, 5);
});
