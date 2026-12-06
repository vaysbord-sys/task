'use strict';
/* V5 «Автобитва» balance gate (§11): a player who never touches anything (the autopilot + the full-elixir leak guard) beats the
   Veteran 30–45 % of the time. The default run pools 300 seeded matches (about 12 s) and allows a 2-point sampling margin;
   BALANCE=1 adds the other policies and levels: a good player ≥ 62 %, card spam ≤ 45 %, and Rookie > Veteran > Warlord.
   Knobs live in D.RT_V5 (tools/rt-sim.js tries them); never the dice bands, the King's 2 ❤ or the eaten-count score. */
const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');
const { sim } = require('../tools/rt-sim.js');

function pooled(n, player, ai, bases) {
  let win = 0, all = 0, errors = 0;
  bases.forEach(b => { const r = sim(n, player, ai, b); win += r.winP1 * r.n; all += r.n; errors += r.errors; });
  return { rate: win / all, errors };
}

test('balance: hands-off vs Veteran wins 30–45 % (300 matches, ±2 pt sampling margin), no engine errors', () => {
  const r = pooled(150, 'handsOff', 'veteran', [5, 77777]);
  assert.equal(r.errors, 0);
  assert.ok(r.rate >= 0.28 && r.rate <= 0.47, 'hands-off win rate ' + r.rate.toFixed(3));
});

test('balance (BALANCE=1): good ≥ 62 %, spam ≤ 45 %, Rookie easier than Veteran easier than Warlord', { skip: !process.env.BALANCE }, () => {
  const bases = [5, 77777, 123456];
  const good = pooled(150, 'good', 'veteran', bases).rate;
  const spam = pooled(150, 'spam', 'veteran', bases).rate;
  const vet = pooled(150, 'handsOff', 'veteran', bases).rate;
  const rook = pooled(150, 'handsOff', 'rookie', bases).rate;
  const war = pooled(150, 'handsOff', 'warlord', bases).rate;
  assert.ok(good >= 0.62, 'good ' + good.toFixed(3));
  assert.ok(spam <= 0.45, 'spam ' + spam.toFixed(3));
  assert.ok(vet >= 0.30 && vet <= 0.45, 'hands-off ' + vet.toFixed(3));
  assert.ok(rook > vet && vet > war, [rook, vet, war].map(x => x.toFixed(3)).join(' > '));
});
