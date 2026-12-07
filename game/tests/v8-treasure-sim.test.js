'use strict';
/* V8 «Сокровища» / Treasure — balance smoke (tools/treasure-sim.js): the §18 gates, relaxed for a small sample so the test stays
   fast; the full table is `node tools/treasure-sim.js gates 500`. */
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../tools/treasure-sim.js');

test('veteran mirror (40 seeds): finishes, no rejects, decisive, rounds and endings in a loose band', () => {
  const r = S.sim(40, 'veteran', 'veteran', 1);
  assert.equal(r.rejects, 0);
  assert.equal(r.unfinished, 0);
  assert.ok(r.rounds.max <= 19, 'max rounds ' + r.rounds.max);
  assert.ok(r.rounds.median >= 11 && r.rounds.median <= 18, 'median rounds ' + r.rounds.median);
  assert.ok(r.ends.camp >= 25, 'camp endings ' + r.ends.camp);
  assert.ok(r.ends.draw <= 10, 'draws ' + r.ends.draw);
  assert.ok(r.p1ShareDecisive >= 30 && r.p1ShareDecisive <= 70, 'P1 share ' + r.p1ShareDecisive);
  assert.ok(r.fights.median >= 12 && r.fights.median <= 36, 'fights ' + r.fights.median);
  assert.ok(r.goldBy12.pct >= 60, 'gold by 12 ' + r.goldBy12.pct);
  assert.ok(r.cannonShare >= 5 && r.cannonShare <= 40, 'cannon share ' + r.cannonShare);
  assert.ok(r.castle >= 80, 'castle ' + r.castle);
  assert.ok(r.aiMs.max < 100, 'AI ms ' + r.aiMs.max);
  assert.ok(r.bounty.p1 >= 3 && r.bounty.p2 >= 3, 'kill bounty ' + JSON.stringify(r.bounty));
  assert.ok(r.elixirBuys.p1 <= r.goldBuys.p1 && r.elixirBuys.p2 <= r.goldBuys.p2, 'elixir buys are the rarer ones');
  assert.ok(r.figuresOnField.max <= 52, 'figures ' + r.figuresOnField.max);
});

test('levels are ordered (30 seeds a seat): warlord and veteran beat the rookie', () => {
  const wr = S.sim(30, 'warlord', 'rookie', 1), rw = S.sim(30, 'rookie', 'warlord', 5);
  const vr = S.sim(30, 'veteran', 'rookie', 1), rv = S.sim(30, 'rookie', 'veteran', 5);
  const both = (a, b) => (a.p1Win + b.p2Win) / 2;
  assert.ok(both(wr, rw) >= 75, 'warlord v rookie ' + both(wr, rw));
  assert.ok(both(vr, rv) >= 60, 'veteran v rookie ' + both(vr, rv));
  [wr, rw, vr, rv].forEach(r => assert.equal(r.rejects, 0));
});
