'use strict';
/* V5 «Автобитва» balance gate (§11, owner targets), re-tuned for the ×2 slower pace and full 16 v 16 armies (2026-12-06): a
   player who never touches anything (the autopilot + the full-elixir card guard) beats the Veteran 35–42 % of the time; a
   realistic good player (the Veteran card brain with human think and drag delays, one tap-tap order every 4 s — no exact odds;
   human reaction times are NOT slowed with the game) wins 70 %+. The default run pools 300 seeded matches (about 15 s) and
   allows a 2-point sampling margin; BALANCE=1 adds the other policies and levels (450 matches per row). Knobs live in D.RT_V5
   (tools/rt-sim.js tries them); never the dice bands, the King's 2 ❤ or the eaten-count score. */
const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');
const { sim } = require('../tools/rt-sim.js');

function pooled(n, player, ai, bases) {
  let win = 0, all = 0, errors = 0;
  const reasons = {};
  bases.forEach(b => {
    const r = sim(n, player, ai, b);
    win += r.winP1 * r.n; all += r.n; errors += r.errors;
    Object.keys(r.reasons).forEach(k => { reasons[k] = (reasons[k] || 0) + r.reasons[k]; });
  });
  return { rate: win / all, errors, reasons, n: all };
}

test('balance: hands-off vs Veteran wins 35–42 % (300 matches, ±2 pt sampling margin), no engine errors, matches stay decisive', () => {
  const r = pooled(150, 'handsOff', 'veteran', [5, 77777]);
  assert.equal(r.errors, 0);
  assert.ok(r.rate >= 0.33 && r.rate <= 0.44, 'hands-off win rate ' + r.rate.toFixed(3));
  // the 3:00 clock still fits 16 v 16 at half pace: most matches end on the board (regicide) or on a lead at time, few in the duel
  assert.ok((r.reasons.duel || 0) / r.n <= 0.05, 'duels ' + JSON.stringify(r.reasons));
  assert.ok((r.reasons.regicide || 0) / r.n >= 0.35, 'regicides ' + JSON.stringify(r.reasons));
});

test('balance (BALANCE=1): realistic good play ≥ 70 %, hands-off 35–42 %, Rookie easier than Veteran easier than Warlord', { skip: !process.env.BALANCE }, () => {
  const bases = [5, 77777, 123456];
  const good = pooled(150, 'realistic', 'veteran', bases).rate;
  const vet = pooled(150, 'handsOff', 'veteran', bases).rate;
  const rook = pooled(150, 'handsOff', 'rookie', bases).rate;
  const war = pooled(150, 'handsOff', 'warlord', bases).rate;
  assert.ok(good >= 0.70, 'realistic good ' + good.toFixed(3));
  assert.ok(vet >= 0.34 && vet <= 0.43, 'hands-off ' + vet.toFixed(3));
  assert.ok(rook > vet && vet > war, [rook, vet, war].map(x => x.toFixed(3)).join(' > '));
});
