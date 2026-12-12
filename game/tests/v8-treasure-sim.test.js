'use strict';
/* V8 «Сокровища» / Treasure — balance smoke (tools/treasure-sim.js): the §18 gates, relaxed for a small sample so the test stays
   fast; the full table is `node tools/treasure-sim.js gates 500`.

   BASH BATTLE is a single manual action-budget mode: each turn a side may fire 1 shot per cannon and 1 per archer, and move
   1 rider + 2 infantry + 1 archer, then end the turn. OWNER-FIX-2 ADDENDUM 19: the match runs until one army is wiped out or
   the 5:00 clock runs out (the sim plays the clock as TURNS.clock rounds, then timeUp); at time-out POINTS decide (banked gold
   + 2 per kill + 10 for the enemy General). The General's fall is not defeat (a third of that army flees, morale breaks). Under
   points the skilled AIs beat the rookie (they shoot and loot better); the castle race of the old limit rule is gone. */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const S = require('../tools/treasure-sim.js');
const D = require('../js/data.js').data.TREASURE_V8;

test('veteran mirror (40 seeds): finishes on the clock, no rejects, decisive, economy and fights in a loose band', () => {
  const r = S.sim(40, 'veteran', 'veteran', 1);
  assert.equal(r.rejects, 0);
  assert.equal(r.unfinished, 0);
  // ADDENDUM 22 / 27 B: real time — no match runs past the 5:00 clock plus the two 1-minute overtimes
  assert.ok(r.secs.max <= (D.TIME.clockMs + 2 * D.STRUCT.ot.ms) / 1000 + 1, 'max seconds ' + r.secs.max);
  assert.equal(r.ends.limit, 0, 'the safety cap never bites');
  // ADDENDUM 27 B: the Ставка destroyed / more towers at 5:00 / the first structure in an overtime / points after the overtimes
  assert.ok(Math.abs(r.ends.hq + r.ends.towers + r.ends.otTower + r.ends.points + r.ends.draw - 100) < 0.5, 'only the STAGE B endings ' + JSON.stringify(r.ends));
  assert.equal(r.ends.wipe + r.ends.time, 0, 'no wipe-out / plain clock ending');
  assert.ok(r.ends.draw <= 10, 'draws ' + r.ends.draw);
  // ±3 σ of a 40-game share (σ ≈ 8): seed noise alone spans 30–70 (tuning pass: 72.5 on these seeds, 46 % on 160 other seeds)
  assert.ok(r.p1ShareDecisive >= 25 && r.p1ShareDecisive <= 75, 'P1 share ' + r.p1ShareDecisive);
  // real time: many short engagements. owner V10 set6 — the two arquebusiers per side now SHOOT: wounded (not killed) units
  // re-engage more, so the median engagement count ticks up; the band's ceiling is loosened 200 → 260 for the firing roster.
  assert.ok(r.fights.median >= 4 && r.fights.median <= 260, 'fights ' + r.fights.median);
  // (owner, after Stage B: GOLD.on false pauses the gold-taking — nothing is looted or banked; the looting game behind the knob)
  if (D.GOLD.on === false) { assert.equal(r.goldBy12.median, 0, 'no gold taken'); assert.equal(r.banked.p1 + r.banked.p2, 0, 'nothing banked'); }
  else assert.ok(r.goldBy12.pct >= 60, 'gold by 12 ' + r.goldBy12.pct);
  assert.ok(r.aiMs.max < 100, 'AI ms ' + r.aiMs.max);
  assert.ok(r.bounty.p1 >= 3 && r.bounty.p2 >= 3, 'kill bounty ' + JSON.stringify(r.bounty));
  // ADDENDUM 22: elixir fills every second (ELIXIR.perSec), so elixir cards are a steady part of the play
  assert.ok(r.elixirBuys.p1 >= 3 && r.elixirBuys.p2 >= 3, 'elixir buys ' + JSON.stringify(r.elixirBuys));
  assert.ok(r.figuresOnField.max <= 52, 'figures ' + r.figuresOnField.max);
  assert.ok(r.generalFall.any >= 0 && r.generalFall.any <= 100);
});

test('skill shows under points: the veteran beats the rookie in both seats; every pairing is clean', () => {
  const vr = S.sim(30, 'veteran', 'rookie', 1), rv = S.sim(30, 'rookie', 'veteran', 5), rr = S.sim(20, 'rookie', 'rookie', 1);
  [vr, rv, rr].forEach(r => {
    assert.equal(r.rejects, 0, 'no rejects ' + r.p1 + ' v ' + r.p2);
    assert.equal(r.unfinished, 0, 'all finished ' + r.p1 + ' v ' + r.p2);
    assert.ok(r.draws <= 12, 'decisive ' + r.p1 + ' v ' + r.p2 + ' draws ' + r.draws);
  });
  const both = (vr.p1Win + rv.p2Win) / 2;
  assert.ok(both >= 55, 'veteran v rookie (both seats) ' + both);
});

test('deploy-phase games: both AIs deploy by template, then play cleanly; a forced template pairing is reproducible', () => {
  const r = S.sim(16, 'veteran', 'veteran', 3, { deploy: true });
  assert.equal(r.rejects, 0); assert.equal(r.unfinished, 0);
  const a = S.play(77, 'veteran', 'veteran', { deploy: true, templates: { p1: 'leftHook', p2: 'archerScreen' } });
  const b = S.play(77, 'veteran', 'veteran', { deploy: true, templates: { p1: 'leftHook', p2: 'archerScreen' } });
  assert.deepEqual(a.templates, { p1: 'leftHook', p2: 'archerScreen' });
  assert.equal(require('../js/treasure.js').treasure.hash(a.rs), require('../js/treasure.js').treasure.hash(b.rs));
  assert.ok(a.rs.over);
});
