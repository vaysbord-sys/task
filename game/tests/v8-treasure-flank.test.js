'use strict';
/* V8 «Сокровища» / Treasure — design21 phase 1: the FLANK command layer (JUDGE §2.2 contract) and the shared code (§3):
   input / check / events / state, last order wins, storm / retreat / bombard life cycles, the capture timer (FORTS.captureMs),
   double elixir (ELIXIR.late), MORALE.ms, TERRAIN.homeFallen, SPEAR.cancelsRiderEdge, CAPS.type, SCORE.fort, the assist
   toggle input, replay determinism with flank inputs, and the AI flankPlan / assist. */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, AIT, X, fresh, only, put, ok, why } = require('./v8-treasure-helpers.js');
const S = require('../tools/treasure-sim.js');

const rt = (seed, extra) => fresh(seed == null ? 1 : seed, Object.assign({ rt: true }, extra || {}));
const tick = (rs, n) => { let evs = []; for (let i = 0; i < (n || 1) && !rs.over; i++) evs = evs.concat(ok(rs, { kind: 'tick', ms: X.TIME.stepMs })); return evs; };
const F = X.FLANK;

test('contract: commands, default state, helpers', () => {
  assert.deepEqual(TR.FLANK_CMDS, ['hold', 'attack', 'storm', 'bombard', 'retreat', 'capture', 'help']);   // ADDENDUM 27 A3: + capture, help
  assert.deepEqual(TR.LANE_FORT, { L: 'w', C: 'big', R: 'e' });
  const rs = rt();
  ['p1', 'p2'].forEach(s => ['L', 'C', 'R'].forEach(l => {
    assert.equal(rs.flank[s][l].cmd, 'attack', 'default «Атаковать»');
    assert.equal(rs.flank[s][l].line, F.lineY);
    assert.equal(rs.flank[s][l].since, 0);
    assert.equal(TR.flankOf(rs, s, l).cmd, 'attack');
  }));
  assert.ok(TR.flankOn(rs));
  assert.deepEqual(TR.flankUnits(rs, 'p1', 'L').sort(), ['p1:A-L', 'p1:CN-L', 'p1:F-L', 'p1:H-L'].sort());
  const p = TR.flankPower(rs, 'p1', 'C');
  assert.ok(p.own > 0 && p.ratio > 0 && typeof p.front === 'number');
  // the turn mode and cfg.flank === false have no flank layer
  assert.equal(TR.flankOn(fresh(1)), false);
  const off = rt(1, { flank: false });
  assert.equal(off.flank, null);
  assert.equal(why(off, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold' }), 'phase');
});

test('check: whys; both sides at any time; advance = attack; all lanes; the hold line is clamped', () => {
  const rs = rt();
  assert.equal(why(rs, { kind: 'flank', side: 'p3', lane: 'L', cmd: 'hold' }), 'side');
  assert.equal(why(rs, { kind: 'flank', side: 'p1', lane: 'X', cmd: 'hold' }), 'lane');
  assert.equal(why(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'dance' }), 'cmd');
  assert.equal(why(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold', line: 'x' }), 'input');
  assert.equal(why(rs, { kind: 'flank', side: 'p2', lane: 'R', cmd: 'storm' }), null);
  let ev = ok(rs, { kind: 'flank', side: 'p2', lane: 'all', cmd: 'advance' });
  assert.equal(ev.filter(e => e.t === 'flank').length, 3);
  assert.ok(ev.every(e => e.t !== 'flank' || (e.cmd === 'attack' && e.by === 'input')));
  ev = ok(rs, { kind: 'flank', side: 'p1', lane: 'C', cmd: 'hold', line: 9999 });
  assert.equal(rs.flank.p1.C.line, F.lineMax);
  ok(rs, { kind: 'flank', side: 'p1', lane: 'C', cmd: 'hold', line: -5 });
  assert.equal(rs.flank.p1.C.line, F.lineMin);
  const d = fresh(1, { rt: true, deployPhase: true });
  assert.equal(why(d, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold' }), 'phase');
});

test('last order wins: a flank command clears personal orders — except gold carriers and units mid-fight', () => {
  const rs = rt();
  ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-L'], to: { x: 150, y: 300 } });
  const a = TR.unit(rs, 'p1:F-L');
  assert.ok(a.order && a.ordered);
  const c = TR.unit(rs, 'p1:A-L'); c.gold = 1; c.order = { kind: 'home', to: { x: 150, y: 20 } };
  const h = TR.unit(rs, 'p1:H-L'); h.order = { kind: 'move', to: { x: 100, y: 300 } }; h.acted = true; h.actT = rs.t + 500;
  const ev = ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold' });
  assert.equal(a.order, null);
  assert.ok(ev.some(e => e.t === 'order' && e.id === 'p1:F-L' && e.order === null));
  assert.equal(c.order.kind, 'home', 'a carrier keeps hauling');
  assert.ok(h.order, 'a unit in a running fight finishes it first');
  assert.equal(h.clearT, h.actT);
});

test('a personal order that ends puts the unit into the flank of the lane it stands in', () => {
  const rs = rt();
  ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-L'], to: { x: 150, y: 140 } });
  const u = TR.unit(rs, 'p1:F-L');
  u.order = null; u.x = 520;                 // the order is over, the unit stands in the right lane
  tick(rs);
  assert.equal(u.wing, 'R');
  assert.equal(u.ordered, false);
  assert.ok(TR.flankUnits(rs, 'p1', 'R').indexOf('p1:F-L') >= 0);
});

test('retreat: the parting strike, then «Держать» by itself', () => {
  const rs = rt(5);
  only(rs, ['p1:F-L', 'p2:F-L']);
  put(rs, 'p1:F-L', 150, 480); put(rs, 'p2:F-L', 150, 480 + X.CONTACT - 10);
  const ev = ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'retreat' });
  const pe = ev.find(e => e.t === 'parting');
  assert.ok(pe, 'a parting strike roll');
  assert.equal(pe.id, 'p1:F-L');
  assert.equal(pe.by, 'p2:F-L');
  assert.equal(typeof pe.dmg, 'number');
  let auto = null;
  for (let i = 0; i < 80 && !auto && !rs.over; i++) auto = tick(rs).find(e => e.t === 'flank' && e.side === 'p1' && e.lane === 'L' && e.by === 'auto');
  if (TR.unit(rs, 'p1:F-L')) {
    assert.ok(auto, 'the retreat ends');
    assert.equal(auto.cmd, F.retreat.then);
  }
});

test('storm: the horn, the fort first, then the structure; a taken fort sends the storm on (storm.afterFort push)', () => {
  const rs = rt();
  let ev = ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'storm' });
  assert.equal(rs.flank.p1.L.objective, 'gate:w');
  const horn = ev.find(e => e.t === 'flankHorn');
  assert.ok(horn && horn.ms === F.storm.hornMs);
  // the fort becomes ours (capture timer) → auto hold
  const isl = TR.island(rs, 'w');
  only(rs, ['p1:F-L']); put(rs, 'p1:F-L', isl.x, isl.y);
  rs.t = 1000; TR._.updateCaptures(rs, ev = []);
  rs.t = 1000 + X.FORTS.captureMs; TR._.updateCaptures(rs, ev = []);
  assert.equal(isl.owner, 'p1');
  // owner, after Stage B: the storm does not stop in the fort — it goes straight on to the lane's enemy tower
  assert.equal(F.storm.afterFort, 'push');
  assert.ok(ev.some(e => e.t === 'flank' && e.by === 'auto' && e.cmd === 'storm' && e.objective === 'tower:p2:L'));
  assert.equal(rs.flank.p1.L.cmd, 'storm');
  assert.equal(rs.flank.p1.L.objective, 'tower:p2:L');
  // with the fort ours a storm goes straight for the lane's enemy tower (ADDENDUM 27 B; was the enemy Camp)
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'storm' });
  assert.equal(rs.flank.p1.L.objective, 'tower:p2:L');
  // the old rule behind the knob: afterFort 'hold' turns a storm that took its fort into «Держать»
  const keep = F.storm.afterFort; F.storm.afterFort = 'hold';
  try {
    const r2 = rt(); ok(r2, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'storm' });
    const i2 = TR.island(r2, 'w'); only(r2, ['p1:F-L']); put(r2, 'p1:F-L', i2.x, i2.y);
    r2.t = 1000; TR._.updateCaptures(r2, ev = []); r2.t = 1000 + X.FORTS.captureMs; TR._.updateCaptures(r2, ev = []);
    assert.ok(ev.some(e => e.t === 'flank' && e.by === 'auto' && e.cmd === 'hold'));
    assert.equal(r2.flank.p1.L.cmd, 'hold');
  } finally { F.storm.afterFort = keep; }
});

test('bombard: with nothing to shoot the flank goes back to «Держать» after idleMs', () => {
  const rs = rt();
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-R']);
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'bombard' });
  let auto = null;
  for (let i = 0; i < (F.bombard.idleMs / X.TIME.stepMs) + 20 && !auto; i++) auto = tick(rs).find(e => e.t === 'flank' && e.lane === 'L' && e.by === 'auto');
  assert.ok(auto);
  assert.equal(auto.cmd, 'hold');
});

test('FORTS.captureMs: a capture ring (isl.capture {side, since, p}), captureOf, captureStop when contested', () => {
  const rs = rt();
  const isl = TR.island(rs, 'e');
  only(rs, ['p2:F-R', 'p1:F-R']); put(rs, 'p2:F-R', isl.x, isl.y); put(rs, 'p1:F-R', 450, 125);
  let ev = []; rs.t = 0; TR._.updateCaptures(rs, ev);
  assert.ok(ev.some(e => e.t === 'captureStart' && e.island === 'e' && e.side === 'p2'));
  rs.t = X.FORTS.captureMs / 2; TR._.updateCaptures(rs, ev = []);
  assert.equal(isl.capture.side, 'p2');
  assert.equal(isl.capture.p, 0.5);
  assert.equal(TR.captureOf(rs, 'e').pct, 50);
  assert.notEqual(isl.owner, 'p2');
  // an enemy steps in: the ring stops
  put(rs, 'p1:F-R', isl.x + 10, isl.y);
  TR._.updateCaptures(rs, ev = []);
  assert.ok(ev.some(e => e.t === 'captureStop'));
  assert.equal(isl.capture, null);
  put(rs, 'p1:F-R', 450, 125);
  rs.t = 10000; TR._.updateCaptures(rs, ev = []);
  rs.t = 10000 + X.FORTS.captureMs; TR._.updateCaptures(rs, ev = []);
  assert.equal(isl.owner, 'p2');
  assert.ok(ev.some(e => e.t === 'capture' && e.island === 'e'));
  assert.equal(TR.captureOf(rs, 'e'), null);
});

test('ELIXIR.late: the last minute fills × mul (rs.elixirMul, event x2 once)', () => {
  const rs = rt();
  rs.elixir.p1 = 0;
  tick(rs);
  const slow = rs.elixir.p1;
  assert.equal(rs.elixirMul, 1);
  rs.t = X.TIME.clockMs - X.ELIXIR.late.ms + 1000;
  rs.elixir.p1 = 0;
  const ev = tick(rs);
  assert.ok(ev.some(e => e.t === 'x2' && e.mul === X.ELIXIR.late.mul));
  assert.equal(rs.elixirMul, X.ELIXIR.late.mul);
  assert.equal(Math.round(rs.elixir.p1 * 1000), Math.round(slow * X.ELIXIR.late.mul * 1000));
  assert.ok(!tick(rs).some(e => e.t === 'x2'), 'once');
});

test('MORALE.ms: the broken morale ends ms after the fall (event moraleEnd)', () => {
  const rs = rt();
  only(rs, ['p1:F-L', 'p2:F-R']);
  TR._.generalFall(rs, 'p2', null, null, []);
  assert.equal(TR.moraleOn(rs, 'p2'), true);
  assert.equal(TR._.moraleFight(rs, 'p2'), X.MORALE.fight);
  let end = null;
  for (let i = 0; i < X.MORALE.ms / X.TIME.stepMs + 5 && !end && !rs.over; i++) end = tick(rs).find(e => e.t === 'moraleEnd');
  assert.ok(end && end.side === 'p2');
  assert.equal(TR.moraleOn(rs, 'p2'), false);
  assert.equal(TR._.moraleFight(rs, 'p2'), 0);
});

test('TERRAIN.homeFallen: part of the home bonus survives the General\'s fall', () => {
  const rs = rt();
  only(rs, ['p1:F-L', 'p2:F-L']);
  put(rs, 'p2:F-L', 300, 900); put(rs, 'p1:F-L', 300, 900 - X.CONTACT + 10);
  const P = () => { const att = TR.unit(rs, 'p1:F-L'), T = TR._.parseTarget(rs, 'p2:F-L'), g = TR._.greedyMarks(rs, null); return TR._.participants(rs, att, T, g.acted, g.helped); };
  assert.equal(P().terrain, X.TERRAIN.home);
  TR._.generalFall(rs, 'p2', null, null, []);
  assert.equal(P().terrain, X.TERRAIN.homeFallen);
});

test('SPEAR.cancelsRiderEdge: a spear wall cancels the rider\'s edge', () => {
  const rs = rt();
  only(rs, ['p1:H-L', 'p2:F-L']);
  put(rs, 'p2:F-L', 150, 500); put(rs, 'p1:H-L', 150, 500 - X.CONTACT + 10);
  const att = TR.unit(rs, 'p1:H-L'), T = TR._.parseTarget(rs, 'p2:F-L'), g = TR._.greedyMarks(rs, null), P = TR._.participants(rs, att, T, g.acted, g.helped);
  const open = TR._.riderEdge(att, P, true, false);
  assert.ok(open > 0);
  assert.equal(TR._.riderEdge(att, P, true, true), 0);
});

test('CAPS.type: a type at its field limit cannot be bought (typeCap); squads count figure by figure', () => {
  const rs = rt();
  only(rs, ['p1:F-L', 'p2:F-R']);
  const foot = () => TR.unitsOf(rs, 'p1').filter(u => u.type === 'foot').length;
  while (foot() < X.CAPS.type.foot) { rs.elixir.p1 = 10; ok(rs, { kind: 'buy', side: 'p1', unit: 'foot', pay: 'elixir' }); }
  assert.equal(foot(), X.CAPS.type.foot, 'never over the limit (1 + 2 + 2 + 2 + the last squad cut to 1)');
  rs.elixir.p1 = 10;
  assert.ok(TR.WHYS.includes('typeCap'));
  assert.equal(why(rs, { kind: 'buy', side: 'p1', unit: 'foot', pay: 'elixir' }), 'typeCap');
  assert.equal(why(rs, { kind: 'buy', side: 'p1', unit: 'archer', pay: 'elixir' }), null);
});

test('SCORE.fort: points for standing forts held (0 = off); points.fort, forts count', () => {
  const rs = rt();
  TR.island(rs, 'w').owner = 'p1'; TR.island(rs, 'big').owner = 'p1'; TR.island(rs, 'e').owner = 'p2';
  const a = TR.score(rs, 'p1'), b = TR.score(rs, 'p2');
  assert.equal(a.points.fort, X.SCORE.fort.small + X.SCORE.fort.big);
  assert.equal(a.forts, 2);
  assert.equal(b.points.fort, X.SCORE.fort.small);
  TR.island(rs, 'w').rubble = true;
  assert.equal(TR.score(rs, 'p1').points.fort, X.SCORE.fort.big, 'rubble scores nothing');
  const keep = X.SCORE.fort;
  try { X.SCORE.fort = 0; assert.equal(TR.score(rs, 'p1').points.fort, 0); } finally { X.SCORE.fort = keep; }
  assert.equal(TR.score(fresh(1), 'p1').points.fort, 0, 'turn mode: off');
});

test('assist: cfg.assist per side, the logged assist input toggles it (replays)', () => {
  const rs = rt(7, { assist: { p2: true } });
  assert.deepEqual(rs.cfg.assist, { p1: false, p2: true });
  assert.equal(why(rs, { kind: 'assist', side: 'p1', on: 'yes' }), 'input');
  const ev = ok(rs, { kind: 'assist', side: 'p1', on: true });
  assert.ok(ev.some(e => e.t === 'assist' && e.on === true));
  assert.equal(rs.cfg.assist.p1, true);
  tick(rs, 3);
  const r = TR.replay({ seed: 7, rt: true, ai: { p1: null, p2: null }, human: ['p1', 'p2'], assist: { p2: true } }, rs.log);
  assert.equal(r.cfg.assist.p1, true);
  assert.equal(TR.hash(r), TR.hash(rs));
  // AI assist: elixir at the cap for autoDeployCapMs → one card
  rs.elixir.p1 = X.ELIXIR.cap; rs.fullT.p1 = rs.t - F.assist.autoDeployCapMs;
  const ins = AIT.assist(rs, 'p1');
  assert.equal(ins.length, 1);
  assert.equal(ins[0].kind, 'buy');
  assert.equal(why(rs, ins[0]), null);
  rs.fullT.p1 = rs.t - 100;
  assert.equal(AIT.assist(rs, 'p1').length, 0);
});

test('replay: a real-time match with flank commands rebuilds the same hash', () => {
  const r = S.play(3, 'veteran', 'rookie', { clockMs: 40000 });
  assert.ok(r.rs.log.some(i => i.kind === 'flank'), 'the AIs gave flank commands');
  assert.equal(r.rejects, 0);
  const b = TR.replay(r.rs.cfg, r.rs.log);
  assert.equal(TR.hash(b), TR.hash(r.rs));
});

test('AI flankPlan: valid input, only changes, cadence; rookie: no storm before rookieNoStormMs, no personal orders', () => {
  const rs = rt(11, { ai: { p1: 'rookie', p2: 'veteran' } });
  const ins = AIT.flankPlan(rs, 'p2', 'veteran', null, true);
  ins.forEach(i => { assert.equal(i.kind, 'flank'); assert.equal(why(rs, i), null); assert.notEqual(i.cmd, rs.flank.p2[i.lane].cmd); });
  rs.t = 5000;   // outside the rookie's 12 s window
  assert.deepEqual(AIT.flankPlan(rs, 'p1', 'rookie'), []);
  // the rookie, with every fort ours and overwhelming power: never storms before 2:00
  rs.islands.forEach(i => { i.owner = 'p1'; });
  only(rs, rs.units.filter(u => u.side === 'p1').map(u => u.id).concat(['p2:F-L']));
  rs.t = 24000;
  assert.ok(AIT.flankPlan(rs, 'p1', 'rookie').every(i => i.cmd !== 'storm'));
  rs.t = X.FLANK.ai.rookieNoStormMs;
  assert.ok(AIT.flankPlan(rs, 'p1', 'rookie', null, true).some(i => i.cmd === 'storm'));
  const plan = AIT.plan(rs, 'p1', 'rookie');
  assert.ok(plan.every(i => i.kind === 'buy' || i.kind === 'fire' || i.kind === 'flank' || i.kind === 'crew'), JSON.stringify(plan.map(i => i.kind)));
});

test('AI flankPlan anti-twitch: a command is kept ≥ minKeepMs (a retreat excepted)', () => {
  const rs = rt(12);
  rs.t = 4000;
  ok(rs, { kind: 'flank', side: 'p2', lane: 'all', cmd: 'hold' });
  rs.flank.p2.L.since = rs.flank.p2.C.since = rs.flank.p2.R.since = 4000;
  rs.t = 4000 + X.FLANK.ai.minKeepMs - 1000;
  assert.ok(AIT.flankPlan(rs, 'p2', 'veteran', null, true).every(i => i.cmd === 'retreat'));
});

test('anti-stall (tuning round 2): a scripted mutual «Держать» face to face resolves into a fight within ~10 s', () => {
  const screen = F.screen, stall = F.stall;
  const run = (on) => {
    F.screen = 1;                       // the holding rows' engage zone = CONTACT: 120 apart, neither row charges by itself
    F.stall = on ? stall : null;
    try {
      const rs = rt(3);
      only(rs, ['p1:F-L', 'p2:F-L']);
      rs.islands.forEach(i => { i.rubble = true; });
      ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold', line: 440 });
      ok(rs, { kind: 'flank', side: 'p2', lane: 'L', cmd: 'hold', line: 440 });
      put(rs, 'p1:F-L', 100, 440); put(rs, 'p2:F-L', 100, 560);
      let fightT = null, breaks = 0;
      for (let i = 0; i < 120 && fightT == null && !rs.over; i++) {
        const evs = tick(rs);
        if (evs.some(e => e.t === 'stallBreak')) breaks++;
        if (evs.some(e => e.t === 'fight')) fightT = rs.t;
      }
      return { fightT, breaks };
    } finally { F.screen = screen; F.stall = stall; }
  };
  assert.ok(stall && stall.ms > 0, 'FLANK.stall is on by default');
  assert.equal(run(false).fightT, null, 'without the breaker the two rows stand 120 apart for 12 s');
  const r = run(true);
  assert.ok(r.breaks >= 1, 'a stallBreak event');
  assert.ok(r.fightT != null && r.fightT <= 10000, 'a fight within 10 s: ' + r.fightT);
});

test('contact always fights (tuning round 2): an attacking unit in melee contact fights even at bad local odds', () => {
  const rs = rt(4);
  only(rs, ['p1:F-L', 'p2:F-L', 'p2:H-L', 'p2:F-C']);
  rs.islands.forEach(i => { i.rubble = true; });
  put(rs, 'p1:F-L', 100, 400);
  put(rs, 'p2:F-L', 100, 470);
  rs.units.filter(u => u.side === 'p2' && u.id !== 'p2:F-L').forEach((u, i) => put(rs, u.id, 120 + 20 * i, 500));
  assert.equal(TR._.chargeOk ? TR._.chargeOk(rs, TR.unit(rs, 'p1:F-L'), TR.unit(rs, 'p2:F-L')) : false, false, 'outnumbered locally');
  const a = TR.flankAction(rs, 'p1:F-L');
  assert.equal(a.kind, 'fight', JSON.stringify(a));
});

test('AI.aimHold (tuning round 2): the veteran holds a weapon that reloads before its next plan, then fires it aimed', () => {
  assert.ok(X.AI.aimHold && X.AI.aimHold.veteran && !X.AI.aimHold.rookie);
  let man = 0, auto = 0;
  S.play(1, 'veteran', 'idle', { clockMs: 60000, onEvents(rs, side, inp, evs) { evs.forEach(e => { if (e.t === 'fire' && e.cannon.slice(0, 2) === 'p1') { if (e.auto) auto++; else man++; } }); } });
  assert.ok(man >= 0.3 * (man + auto) && man >= 3, 'veteran shots are aimed (round 1: ~1 % of them): ' + man + ' aimed / ' + auto + ' automatic');
});
