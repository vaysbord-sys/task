'use strict';
/* V8 BASH BATTLE — OWNER-FIX-2 ADDENDUM 21 (lanes, auto-march, persistent attack / capture orders, hold, groups, reach, beginBattle
   'hand', no budget) and ADDENDUM 22 (REAL TIME: { kind:'tick', ms } fixed 100 ms steps, elixir per second, fight / reload
   cooldowns in ms, buy at a dropped cell, timeUp / cap / wipe, AI thinking every AI.think ms, deterministic replay). */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, AIT, X, fresh, only, put, ok, why } = require('./v8-treasure-helpers.js');

const rt = (seed, extra) => fresh(seed, Object.assign({ rt: true }, extra || {}));
/** tick `ms` in one input; returns the events */
const tick = (rs, ms) => ok(rs, { kind: 'tick', ms });
/** tick in steps until fn(events, rs) is truthy or `max` ms pass; returns { t, events } of the hit (or null) */
function until(rs, fn, max) {
  for (let t = 0; t < max && !rs.over; t += X.TIME.stepMs) {
    const ev = tick(rs, X.TIME.stepMs);
    if (fn(ev, rs)) return { t: rs.t, events: ev };
  }
  return null;
}

// ---------------------------------------------------------------- ADDENDUM 21: knobs, lanes
test('knobs: budget off, lanes, hold, time, speeds (units / s), fight period, reloads in ms, elixir per second, AI think', () => {
  assert.equal(X.BUDGET.enabled, false);
  assert.deepEqual(X.LANES, { L: 100, C: 300, R: 500 });
  assert.ok(X.HOLD.ms >= 6000 && X.HOLD.ms <= 10000 && X.HOLD.turns >= 1);
  assert.equal(X.TIME.stepMs, 100);
  // ADDENDUM 27 B: the cap leaves room for the two 1-minute overtimes (5:00 + 2 × 1:00 + slack)
  assert.ok(X.TIME.capMs > X.TIME.clockMs + 2 * X.STRUCT.ot.ms && X.TIME.capMs <= X.TIME.clockMs + 2 * X.STRUCT.ot.ms + 60000);
  ['horse', 'foot', 'archer', 'grenadier', 'cannon'].forEach(t => assert.ok(X.SPEED[t] > 0, t));
  assert.ok(X.SPEED.horse > X.SPEED.foot && X.SPEED.foot > X.SPEED.cannon);
  assert.ok(X.FIGHT.periodMs > 0 && X.ARCHER.reloadMs > 0 && X.CANNON.reloadMs > X.ARCHER.reloadMs);
  assert.ok(X.ELIXIR.perSec > 0);
  assert.ok(X.AI.think.rookie >= X.AI.think.veteran && X.AI.think.veteran >= X.AI.think.warlord);
  assert.equal(AIT.thinkMs('veteran'), X.AI.think.veteran);
  const rs = fresh(1);
  assert.equal(TR.budget(rs, 'p1').manual, false, 'no action budget');
  ['F-L', 'F-CL', 'F-CR', 'F-R'].forEach(id => ok(rs, { kind: 'order', ids: ['p1:' + id], to: { x: 300, y: 300 } }));
});

test('lanes: laneOf(x) (x < 200 L, x > 400 R, else C); LANE_FORT; every unit starts with its wing = laneOf(x)', () => {
  assert.deepEqual([TR.laneOf(0), TR.laneOf(199), TR.laneOf(200), TR.laneOf(300), TR.laneOf(400), TR.laneOf(401), TR.laneOf(600)], ['L', 'L', 'C', 'C', 'C', 'R', 'R']);
  assert.equal(TR.laneOf(null), 'C');
  assert.deepEqual(TR.LANE_FORT, { L: 'w', C: 'big', R: 'e' });
  const rs = fresh(2);
  rs.units.forEach(u => assert.equal(u.wing, TR.laneOf(u.x), u.id));
  assert.equal(TR.unit(rs, 'p1:F-CL').wing, 'C');
});

test('auto-march: an idle unit marches on its lane fort (gate), then on the enemy Camp; autoPlan previews it; auto:false switches it off', () => {
  const rs = fresh(3);
  only(rs, ['p1:F-L', 'p1:F-CL', 'p2:F-R']);
  const fl = TR.unit(rs, 'p1:F-L'), fc = TR.unit(rs, 'p1:F-CL');
  assert.equal(TR.marchTarget(rs, fl), 'gate:w');
  assert.equal(TR.marchTarget(rs, fc), 'gate:big');
  const plan = TR.autoPlan(rs, 'p1');
  assert.deepEqual(plan.map(p => [p.id, p.kind, p.target]), [['p1:F-L', 'march', 'gate:w'], ['p1:F-CL', 'march', 'gate:big']]);
  const y0 = fl.y;
  const ev = ok(rs, { kind: 'endTurn' });
  assert.ok(fl.y > y0, 'marched forward');
  assert.ok(ev.some(e => e.t === 'move' && e.id === 'p1:F-L' && e.auto));
  // once the lane fort is held → the enemy Camp
  TR.island(rs, 'w').owner = 'p1';
  assert.equal(TR.marchTarget(rs, fl), 'camp:p2');
  // off
  const r2 = fresh(3, { auto: false });
  only(r2, ['p1:F-L', 'p2:F-R']);
  const y1 = TR.unit(r2, 'p1:F-L').y;
  ok(r2, { kind: 'endTurn' });
  assert.equal(TR.unit(r2, 'p1:F-L').y, y1);
  assert.deepEqual(TR.autoPlan(r2, 'p1'), []);
});

test('beginBattle refuses with units still in the hand (why "hand"); beginBattle(rs, true) forces (the rest auto-placed)', () => {
  const rs = fresh(4, { deployPhase: true });
  TR.place(rs, 'p1', 'F-L', 100, 125);
  assert.equal(TR.beginBattle(rs)[0].why, 'hand');
  assert.equal(rs.phase, 'deploy');
  assert.ok(TR.WHYS.indexOf('hand') >= 0);
  const ev = TR.beginBattle(rs, true);
  assert.ok(ev.find(e => e.t === 'deployed'));
  assert.equal(rs.phase, 'plan'); assert.equal(rs.rt, true, 'the battle starts in real time');
  // cfg.rt === false keeps the turn mode
  const r2 = fresh(4, { deployPhase: true, rt: false });
  TR.autoDeploy(r2, 'p1'); TR.beginBattle(r2);
  assert.equal(r2.rt, false);
});

// ---------------------------------------------------------------- ADDENDUM 22: the clock
test('tick: fixed 100 ms steps, the remainder carries; step() = tick; ms ≤ 0 rejected; endTurn harmless in real time', () => {
  const rs = rt(5, { auto: false });
  assert.equal(rs.rt, true); assert.equal(rs.t, 0);
  tick(rs, 250);
  assert.equal(rs.t, 200); assert.equal(rs.acc, 50);
  tick(rs, 50);
  assert.equal(rs.t, 300); assert.equal(rs.acc, 0);
  TR.step(rs, 100);
  assert.equal(rs.t, 400);
  TR.step(rs);
  assert.equal(rs.t, 500);
  assert.equal(why(rs, { kind: 'tick', ms: 0 }), 'input');
  assert.equal(why(rs, { kind: 'tick', ms: -5 }), 'input');
  assert.equal(why(rs, { kind: 'tick' }), 'input');
  ok(rs, { kind: 'endTurn' });
  assert.equal(rs.t, 500, 'endTurn does not advance the clock');
  // the first tick of a turn-mode state switches it to real time
  const r2 = fresh(5);
  assert.equal(r2.rt, false);
  tick(r2, 100);
  assert.equal(r2.rt, true); assert.equal(r2.t, 100);
});

test('both sides act at any time (no turn check); elixir fills continuously at ELIXIR.perSec', () => {
  const rs = rt(6, { auto: false });
  assert.equal(why(rs, { kind: 'order', ids: ['p2:F-CR'], to: { x: 300, y: 700 }, side: 'p2' }), null);
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-CR'], to: { x: 300, y: 300 }, side: 'p1' }), null);
  const e0 = rs.elixir.p1;
  tick(rs, 1000);
  assert.ok(Math.abs(rs.elixir.p1 - Math.min(X.ELIXIR.cap, e0 + X.ELIXIR.perSec)) < 1e-6);
  assert.equal(rs.elixir.p1, rs.elixir.p2);
  tick(rs, 60000);
  assert.equal(rs.elixir.p1, X.ELIXIR.cap, 'capped');
});

test('buy at a dropped cell: snapped into the own deploy zone (rows 1–3), else "zone"; a taken cell → the nearest free one; wing from x', () => {
  const rs = rt(7, { auto: false });
  rs.elixir.p1 = 40; rs.elixir.p2 = 40;   // ADDENDUM 24: real-time buys are elixir-only
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', x: 300, y: 500 }), 'zone');
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', side: 'p2', x: 300, y: 100 }), 'zone', 'p2 deploys at the top');
  let ev = ok(rs, { kind: 'buy', unit: 'foot', x: 560, y: 10 });
  let b = ev.find(e => e.t === 'buy');
  // ADDENDUM 27 B: the corner cell (550, 25) is the right tower's — the drop lands on the nearest free cell of that wing
  assert.notDeepEqual([b.x, b.y], [550, 25]);
  assert.ok(Math.hypot(b.x - 560, b.y - 10) <= 100 && b.lane === 'R', JSON.stringify(b));
  const u = TR.unit(rs, b.id);
  assert.deepEqual([u.x, u.y, u.wing], [b.x, b.y, 'R']);
  // a taken cell (the right cannon's) → the nearest free cell
  ev = ok(rs, { kind: 'buy', unit: 'foot', x: 550, y: 125 });
  b = ev.find(e => e.t === 'buy');
  assert.notDeepEqual([b.x, b.y], [550, 125]);
  assert.ok(Math.hypot(b.x - 550, b.y - 125) <= 150, JSON.stringify(b));   // ADDENDUM 27 B: (550, 25) is the tower's — the free ring is wider
  // p2 mirrored (owner V10 set6: row 3 centre now holds p2's arquebusier, so buy on the free row-4 centre)
  ev = ok(rs, { kind: 'buy', unit: 'horse', side: 'p2', x: 290, y: 830 });
  b = ev.find(e => e.t === 'buy');
  assert.deepEqual([b.x, b.y, b.lane], [300, 825, 'C']);
  // a bought unit acts at once in real time (no 'fresh' wait) and marches on its lane
  assert.equal(why(rs, { kind: 'order', ids: [b.id], to: { x: 50, y: 700 }, side: 'p2' }), null);
  assert.equal(TR.marchTarget(rs, TR.unit(rs, b.id)), 'gate:big');
});

test('auto-march in real time: a unit covers SPEED × seconds; first contact of a default start comes ~8–14 s in', () => {
  const rs = rt(8);
  only(rs, ['p1:F-L', 'p2:F-R', 'p1:A-R']);
  const u = TR.unit(rs, 'p1:F-L'), x0 = u.x, y0 = u.y;
  tick(rs, 1000);
  const d = Math.hypot(u.x - x0, u.y - y0);
  assert.ok(u.y > y0 && d <= X.SPEED.foot + 1 && d >= X.SPEED.foot * 0.75, 'moved ' + d);
  // a full default start, both sides idle: the first melee fight
  const r2 = rt(9);
  const hit = until(r2, ev => ev.some(e => e.t === 'fight'), 30000);
  assert.ok(hit, 'a fight within 30 s');
  assert.ok(hit.t >= 6000 && hit.t <= 16000, 'first contact at ' + hit.t + ' ms');
});

test('order to a spot: move, then hold HOLD.ms (hold events with leftMs, once per second), then the auto-march resumes', () => {
  const rs = rt(10);
  only(rs, ['p1:F-CL', 'p2:F-R', 'p2:A-R']);
  ok(rs, { kind: 'order', ids: ['p1:F-CL'], to: { x: 250, y: 250 } });
  const u = TR.unit(rs, 'p1:F-CL');
  const arr = until(rs, ev => ev.some(e => e.t === 'hold' && e.id === u.id && e.arrived), 20000);
  assert.ok(arr, 'arrived');
  assert.ok(Math.hypot(u.x - 250, u.y - 250) <= 12 + X.SPACING);
  assert.equal(TR.holding(u), true);
  assert.equal(TR.holdLeft(u), X.HOLD.ms);
  assert.equal(TR.holdLeft(rs, u.id), X.HOLD.ms);
  const at = { x: u.x, y: u.y }, holds = [];
  const done = until(rs, ev => { ev.filter(e => e.t === 'hold' && e.id === u.id).forEach(e => holds.push(e.leftMs)); return !u.order; }, X.HOLD.ms + 1000);
  assert.ok(done, 'the hold ran out');
  assert.equal(holds[holds.length - 1], 0);
  assert.ok(holds.length >= X.HOLD.ms / 1000 - 1 && holds.length <= X.HOLD.ms / 1000 + 1, holds.join(','));
  assert.deepEqual({ x: u.x, y: u.y }, at, 'stood still while holding');
  tick(rs, 1000);
  assert.ok(u.y > at.y, 'marching again');
});

test('persistent attack order: a rider chases a far unit and fights it; the order lasts until the target is gone', () => {
  const rs = rt(11, { auto: false });
  only(rs, ['p1:H-L', 'p2:F-R', 'p2:A-R']);
  put(rs, 'p2:F-R', 450, 700);
  ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:F-R' });
  const h = TR.unit(rs, 'p1:H-L');
  assert.deepEqual([h.order.kind, h.order.target], ['attack', 'p2:F-R']);
  tick(rs, 3000);
  assert.equal(h.order && h.order.target, 'p2:F-R', 'still on it while chasing');
  const f = until(rs, ev => ev.some(e => e.t === 'fight' && e.att === 'p1:H-L'), 40000);
  assert.ok(f, 'fought');
  if (TR.unit(rs, 'p2:F-R')) assert.equal(h.order && h.order.target, 'p2:F-R', 'the target stands → the order stands');
});

test('fight cooldown: an engagement resolves every FIGHT.periodMs (not every step)', () => {
  const rs = rt(12, { auto: false });
  only(rs, ['p1:F-L', 'p2:F-R', 'p1:A-R', 'p2:A-L']);
  put(rs, 'p1:F-L', 300, 460); put(rs, 'p2:F-R', 300, 540);
  put(rs, 'p1:A-R', 590, 25); put(rs, 'p2:A-L', 10, 975);
  TR.unit(rs, 'p1:F-L').hp = 500; TR.unit(rs, 'p2:F-R').hp = 500;
  ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-R' });
  const ts = [];
  for (let t = 0; t < 3 * X.FIGHT.periodMs + 200 && !rs.over; t += 100) {
    const ev = tick(rs, 100);
    ev.filter(e => e.t === 'fight' && e.att === 'p1:F-L').forEach(() => ts.push(rs.t));
  }
  assert.ok(ts.length >= 2, 'fights ' + ts.join(','));
  for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= X.FIGHT.periodMs, ts.join(','));
});

test('archer: an attack order on a far unit closes in to range, then shoots on ARCHER.reloadMs', () => {
  const rs = rt(13, { auto: false });
  only(rs, ['p1:A-L', 'p2:F-R', 'p2:A-R']);
  put(rs, 'p2:F-R', 100, 800); TR.unit(rs, 'p2:F-R').hp = 1000;
  put(rs, 'p2:A-R', 590, 975);
  ok(rs, { kind: 'attack', id: 'p1:A-L', target: 'p2:F-R' });
  const a = TR.unit(rs, 'p1:A-L'), y0 = a.y, shots = [];
  for (let t = 0; t < 40000 && shots.length < 3; t += 100) {
    tick(rs, 100);
    if (a.firedT === rs.t) shots.push(rs.t);
  }
  assert.ok(a.y > y0, 'walked into range');
  assert.ok(shots.length >= 2, 'shots ' + shots.join(','));
  for (let i = 1; i < shots.length; i++) assert.ok(shots[i] - shots[i - 1] >= X.ARCHER.reloadMs, shots.join(','));
  assert.equal(a.order && a.order.target, 'p2:F-R', 'still ordered');
});

test('cannon: a manual fire, then "reload" for CANNON.reloadMs; idle cannons fire on their own; q = AIM.q unless given', () => {
  const rs = rt(14, { auto: false });
  put(rs, 'p2:F-CR', 80, 400);
  const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR', q: 0.9 });
  const f = ev.find(e => e.t === 'fire');
  assert.equal(f.q, 0.9); assert.ok(!f.auto);
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' }), 'reload');
  tick(rs, X.CANNON.reloadMs - 100);
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' }), 'reload');
  tick(rs, 100);
  if (TR.unit(rs, 'p2:F-CR')) assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' }), null);
  // auto fire (rs.auto on): an idle crewed cannon shoots by itself with the human q = AIM.q
  const r2 = rt(14);
  const hit = until(r2, e2 => e2.some(e => e.t === 'fire' && e.auto && e.cannon && e.cannon.indexOf('p1:CN') === 0), 20000);
  assert.ok(hit, 'an automatic shot');
  const af = hit.events.find(e => e.t === 'fire' && e.auto && e.cannon.indexOf('p1:CN') === 0);
  assert.equal(af.q, X.AIM.q);
});

test('cannon attack order (persistent): it fires at the target every reload while the target stands', () => {
  const rs = rt(15, { auto: false });
  put(rs, 'p2:F-CR', 80, 450); TR.unit(rs, 'p2:F-CR').hp = 5000;
  ok(rs, { kind: 'attack', id: 'p1:CN-L', target: 'p2:F-CR' });
  const shots = [];
  for (let t = 0; t < 2 * X.CANNON.reloadMs + 500; t += 100) {
    const ev = tick(rs, 100);
    ev.filter(e => e.t === 'fire' && e.cannon === 'p1:CN-L').forEach(e => { assert.equal(e.target, 'p2:F-CR'); shots.push(rs.t); });
  }
  assert.ok(shots.length >= 2, shots.join(','));
  assert.ok(shots[1] - shots[0] >= X.CANNON.reloadMs);
});

test('capture order: { order, target: "gate:w" } takes the npc fort (capture event, owner flips)', () => {
  const rs = rt(16, { auto: false });
  only(rs, ['p1:H-L', 'p2:A-R']);
  put(rs, 'p2:A-R', 590, 975);
  ok(rs, { kind: 'order', ids: ['p1:H-L'], target: 'gate:w' });
  const hit = until(rs, ev => ev.some(e => e.t === 'capture' && e.island === 'w'), 40000);
  assert.ok(hit, 'captured');
  assert.equal(TR.island(rs, 'w').owner, 'p1');
});

test('groups: one id per group, one lane (the centroid lane), the slowest member\'s pace; orders cover the whole group; ungroup', () => {
  const rs = rt(17, { auto: false });
  only(rs, ['p1:H-CL', 'p1:F-CL', 'p2:A-R']);
  put(rs, 'p2:A-R', 590, 975);
  const ev = ok(rs, { kind: 'group', ids: ['p1:H-CL', 'p1:F-CL'] });
  const g = ev.find(e => e.t === 'group');
  assert.ok(g && /^g\d+$/.test(g.group)); assert.equal(g.lane, 'C');
  const h = TR.unit(rs, 'p1:H-CL'), f = TR.unit(rs, 'p1:F-CL');
  assert.equal(h.group, g.group); assert.equal(f.group, g.group);
  assert.equal(TR.paceOf(rs, h), TR.paceOf(rs, f));
  assert.ok(Math.abs(TR.paceOf(rs, h) - X.SPEED.foot * X.TIME.stepMs / 1000) < 1e-9);
  ok(rs, { kind: 'order', ids: ['p1:H-CL'], to: { x: 300, y: 600 } });
  assert.ok(f.order && f.order.kind === 'move', 'the order covers the group');
  const hy = h.y;
  tick(rs, 1000);
  assert.ok(h.y - hy <= X.SPEED.foot + 2, 'the rider keeps the foot pace: ' + (h.y - hy));
  // one: true orders a single member
  ok(rs, { kind: 'stop', ids: ['p1:H-CL', 'p1:F-CL'] });
  ok(rs, { kind: 'order', ids: ['p1:H-CL'], to: { x: 300, y: 300 }, one: true });
  assert.ok(!f.order);
  const ue = ok(rs, { kind: 'ungroup', group: g.group }).find(e => e.t === 'ungroup');
  assert.ok(ue); assert.equal(h.group, null); assert.equal(f.group, null);
});

test('reach(): tile-cell centres within ~previewMs of travel (a fresh state has cells; a gunner none); pathOf gives the dotted path', () => {
  const rs = rt(18);
  const u = TR.unit(rs, 'p1:F-CL');
  const cells = TR.reach(rs, u.id);
  assert.ok(cells.length >= 3, 'cells ' + cells.length);
  const R = X.SPEED.foot * X.TIME.previewMs / 1000;
  cells.forEach(c => {
    assert.equal(c.x % 50, 0); assert.equal((c.y - 25) % 50, 0);
    assert.ok(Math.abs(c.y - u.y) <= R + 0.5 && Math.abs(c.x - u.x) <= R + 50);
  });
  assert.deepEqual(TR.reach(rs, 'p1:G-L'), []);
  const p = TR.pathOf(rs, u.id, { x: 300, y: 400 });
  assert.ok(Array.isArray(p) && p.length >= 2);
  const wp = TR.walkPreview(rs, u.id, { x: 300, y: 400 });
  assert.ok(wp.secs > 0);
});

test('time: timeUp → the tower count / overtime (ADDENDUM 27 B); the battle-time cap ends a match ("limit"); no wipe ending while the Ставка stands', () => {
  const rs = rt(19, { auto: false });
  ok(rs, { kind: 'timeUp' });
  assert.ok(!rs.over && rs.ot && rs.ot.n === 1, '0–0 towers → overtime 1');
  const r2 = rt(19, { auto: false });
  r2.t = X.TIME.capMs - 200;
  tick(r2, 1000);
  assert.ok(r2.over); assert.ok(['limit', 'draw'].indexOf(r2.over.reason) >= 0, r2.over.reason);
  assert.ok(r2.t <= X.TIME.capMs, 'stops at the cap');
  const r3 = rt(20, { auto: false });
  r3.units = r3.units.filter(u => u.side === 'p1' || u.id === 'p2:F-R');
  r3.units.find(u => u.id === 'p2:F-R').hp = 1;
  put(r3, 'p2:F-R', 300, 300); put(r3, 'p1:F-CL', 300, 230);
  ok(r3, { kind: 'attack', id: 'p1:F-CL', target: 'p2:F-R' });
  const hit = until(r3, () => !TR.unit(r3, 'p2:F-R'), 10000);
  assert.ok(hit, 'the last foe falls'); assert.ok(!r3.over, 'a wiped army keeps its Ставка: the battle goes on');
});

test('AI in real time: valid plans at any time (no endTurn), buys land in the own zone; a whole match replays exactly from its log', () => {
  const rs = TR.create({ seed: 21, ai: { p1: 'veteran', p2: 'warlord' }, human: [], rt: true });
  const next = { p1: 0, p2: 0 };
  let rejects = 0, buys = 0;
  while (!rs.over && rs.t < 60000) {
    for (const s of ['p1', 'p2']) {
      if (rs.t < next[s]) continue;
      next[s] = rs.t + AIT.thinkMs(rs.cfg.ai[s]);
      for (const i of AIT.plan(rs, s, rs.cfg.ai[s])) {
        assert.notEqual(i.kind, 'endTurn');
        if (i.kind === 'buy') { buys++; assert.ok(i.x != null && i.y != null, 'a buy names its cell'); }
        const r = TR.apply(rs, i);
        if (!r.ok) rejects++;
      }
    }
    tick(rs, 100);
  }
  assert.equal(rejects, 0);
  assert.ok(buys > 0);
  rs.units.forEach(u => assert.ok(u.x >= 0 && u.x <= 600 && u.y >= 0 && u.y <= 1000));
  const rp = TR.replay(rs.cfg, rs.log);
  assert.equal(TR.hash(rp), TR.hash(rs));
  assert.equal(rp.t, rs.t);
});

test('determinism: the same inputs give the same state; a buySpot is a valid zone cell', () => {
  const a = rt(22), b = rt(22);
  for (let i = 0; i < 50; i++) { tick(a, 100); tick(b, 100); }
  assert.equal(TR.hash(a), TR.hash(b));
  const s = AIT.buySpot(a, 'p2', 'foot', 'veteran', () => 0.5);
  assert.ok(s && s.y >= 850, JSON.stringify(s));
});

// ---------------------------------------------------------------- real-time tuning pass: hold fire, waves
test('hold fire while aiming: { kind:"aim", on } stops a weapon\'s own fire; a manual fire still works; it lets go after TIME.aimHoldMs', () => {
  const rs = rt(41);
  put(rs, 'p2:F-CR', 80, 400); TR.unit(rs, 'p2:F-CR').hp = 5000;
  assert.equal(why(rs, { kind: 'aim', cannon: 'p1:CN-L', on: 'yes' }), 'input');
  assert.equal(why(rs, { kind: 'aim', cannon: 'p2:CN-L', on: true, side: 'p1' }), 'unit');
  assert.equal(why(rs, { kind: 'aim', cannon: 'p1:F-L', on: true }), 'unit');
  const ev = ok(rs, { kind: 'aim', cannon: 'p1:CN-L', on: true });
  const a = ev.find(e => e.t === 'aim');
  assert.equal(a.on, true); assert.equal(a.untilT, rs.t + X.TIME.aimHoldMs);
  assert.ok(TR.heldFire(rs, TR.unit(rs, 'p1:CN-L')));
  // held: no automatic shot of that gun while the hold lasts
  let auto = 0;
  for (let t = 0; t < X.TIME.aimHoldMs - 200; t += 100) tick(rs, 100).forEach(e => { if (e.t === 'fire' && e.cannon === 'p1:CN-L' && e.auto) auto++; });
  assert.equal(auto, 0, 'no auto fire while held');
  // a manual shot works and restarts the hold
  const f = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR', q: 0.6 }).find(e => e.t === 'fire');
  assert.ok(f && !f.auto);
  assert.equal(TR.unit(rs, 'p1:CN-L').holdT, rs.t + X.TIME.aimHoldMs);
  // released by hand → it fires on its own again after the reload
  TR.holdFire(rs, 'p1:CN-L', false);
  assert.ok(!TR.heldFire(rs, TR.unit(rs, 'p1:CN-L')));
  const hit = until(rs, e2 => e2.some(e => e.t === 'fire' && e.cannon === 'p1:CN-L' && e.auto), X.CANNON.reloadMs + 2000);
  assert.ok(hit, 'auto fire resumes');
  // never stuck: a hold with no shot lets go by itself after aimHoldMs
  TR.holdFire(rs, 'p1:CN-L', true);
  tick(rs, X.TIME.aimHoldMs);
  assert.ok(!TR.heldFire(rs, TR.unit(rs, 'p1:CN-L')));
});

test('auto-march waves: idle melee units wait at the rally line, then the lane goes together (event wave)', () => {
  const W = X.AUTO.wave;
  const rs = rt(42);
  const hit = until(rs, e2 => e2.some(e => e.t === 'wave' && e.side === 'p1'), 20000);
  assert.ok(hit, 'a wave is released');
  const w = hit.events.find(e => e.t === 'wave' && e.side === 'p1');
  assert.ok(['L', 'C', 'R'].indexOf(w.lane) >= 0 && w.ids.length >= 1);
  // a released unit walks at its wave's slowest pace
  rs.units.filter(u => u.wave && !u.order && !u.group).forEach(u => {
    const mates = rs.units.filter(o => o.wave === u.wave && o.side === u.side && !o.order);
    const slow = Math.min.apply(null, mates.map(o => X.SPEED[o.type])) * X.TIME.stepMs / 1000;
    assert.ok(Math.abs(TR.paceOf(rs, u) - slow) < 1e-9, u.id);
  });
  // the knob off (y 0): no waves
  const y0 = W.y; W.y = 0;
  try { const r3 = rt(42); assert.equal(until(r3, e2 => e2.some(e => e.t === 'wave'), 8000), null); } finally { W.y = y0; }
});
