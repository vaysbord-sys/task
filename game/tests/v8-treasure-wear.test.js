'use strict';
/* V8 «Сокровища» / Treasure — the owner's rules after Stage B:
   1. GOLD.on false pauses gold-taking in the real-time battle (empty forts, no load / haul / loot, no AI LOAD job); the score runs
      on kills, forts held, razed forts, the General and the towers.
   2. FORTS.wear: forts are only captured and WORN DOWN — every melee engagement started near a fort adds 1 (a storm on its gate
      stormW), at small / big it falls to rubble (no capture, no shelter, no fort points) and the side that landed the last one
      scores wear.pts.
   3. FLANK.push: «Атаковать» takes the lane fort, then pushes on to the enemy tower / the Ставка (a garrison stays); a storm that
      took its fort goes straight on (storm.afterFort 'push'); in AI v AI matches the troops get past the fort line and hit the
      enemy structures. */
const test = require('node:test');
const assert = require('node:assert');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const path = require('path');
const { TR, X, fresh, only, put, ok } = require('./v8-treasure-helpers.js');
const SIM = require(path.join(__dirname, '..', 'tools', 'treasure-sim.js'));

const rt = (seed, extra) => fresh(seed == null ? 1 : seed, Object.assign({ rt: true }, extra || {}));
const W = X.FORTS.wear;
function withKnob(obj, key, val, fn) { const keep = obj[key]; obj[key] = val; try { return fn(); } finally { obj[key] = keep; } }

test('knobs: GOLD.on false, FORTS.wear { small 8, big 15, stormW 1.5, pts } (owner V10: halved), FLANK.push on, storm.afterFort push', () => {
  assert.equal(X.GOLD.on, false);
  assert.equal(W.on, true);
  assert.equal(W.small, 8); assert.equal(W.big, 15); assert.equal(W.stormW, 1.5);
  assert.ok(W.r > 0 && W.pts.small > 0 && W.pts.big > W.pts.small);
  assert.equal(X.FLANK.push.on, true);
  assert.equal(X.FLANK.storm.afterFort, 'push');
});

test('GOLD.on false: a real-time match starts with empty forts (create rt / deployment / beginBattle / the first tick); the turn mode keeps its gold', () => {
  rt().islands.forEach(i => assert.equal(i.gold, 0, i.id));
  fresh(1, { deployPhase: true }).islands.forEach(i => assert.equal(i.gold, 0, i.id));
  const tm = fresh(1);                                   // no real time yet: the gold stays until the battle turns real time
  assert.equal(TR.island(tm, 'big').gold, X.GOLD.big);
  ok(tm, { kind: 'tick', ms: X.TIME.stepMs });
  tm.islands.forEach(i => assert.equal(i.gold, 0, i.id));
  withKnob(X.GOLD, 'on', true, () => {
    assert.equal(TR.island(rt(), 'big').gold, X.GOLD.big);
    assert.equal(TR.island(rt(), 'w').gold, X.GOLD.small);
  });
});

test('GOLD.on false: a full veteran v veteran match never loads, hauls or banks gold — and the points still decide', () => {
  let loads = 0;
  const r = SIM.play(3, 'veteran', 'veteran', { onEvents(rs, side, inp, evs) { evs.forEach(e => { if (e.t === 'load' || e.t === 'unload' || e.t === 'pickup') loads++; }); } });
  assert.equal(loads, 0);
  assert.ok(r.rs.over);
  ['p1', 'p2'].forEach(s => {
    const sc = TR.score(r.rs, s);
    assert.equal(sc.gold, 0);
    assert.equal(sc.total, sc.points.kills + sc.points.general + sc.points.fort + (sc.points.razed || 0));
    assert.ok(sc.points.kills > 0, 'kills score');
  });
});

test('wear: a melee engagement near a fort adds 1 — once per engagement (the same pair again within gapMs is the same battle)', () => {
  const rs = rt();
  only(rs, ['p1:F-L', 'p2:F-L']);
  const isl = TR.island(rs, 'w');
  const a = put(rs, 'p1:F-L', isl.x - 10, isl.y - isl.r - 20), b = put(rs, 'p2:F-L', isl.x + 10, isl.y - isl.r - 20);
  let ev = [];
  TR._.fightWear(rs, a, b.id, { x: isl.x, y: isl.y - isl.r - 20 }, null, ev);
  assert.equal(isl.wear, 1);
  assert.ok(ev.some(e => e.t === 'fortWear' && e.island === 'w' && e.wear === 1 && e.of === W.small));
  rs.t += W.gapMs - 100;
  TR._.fightWear(rs, a, b.id, { x: isl.x, y: isl.y - isl.r - 20 }, null, ev = []);
  assert.equal(isl.wear, 1, 'the same battle');
  rs.t += W.gapMs + 100;
  TR._.fightWear(rs, a, b.id, { x: isl.x, y: isl.y - isl.r - 20 }, null, ev = []);
  assert.equal(isl.wear, 2, 'a new battle after a pause');
  // far from every fort: no wear
  const before = rs.islands.map(i => i.wear);
  TR._.fightWear(rs, b, a.id, { x: 300, y: 250 }, null, ev = []);
  assert.deepEqual(rs.islands.map(i => i.wear), before);
  // a storm on the gate: stormW
  TR._.fightWear(rs, b, 'gate:w:p2', isl, isl, ev = []);
  assert.equal(isl.wear, 2 + W.stormW);
});

test('wear: a real fight next to a fort (resolveFight) wears it; the turn mode never does', () => {
  const rs = rt();
  only(rs, ['p1:F-L', 'p2:F-L']);
  const isl = TR.island(rs, 'w');
  put(rs, 'p1:F-L', isl.x, isl.y - isl.r - 15); put(rs, 'p2:F-L', isl.x, isl.y - isl.r - 15 + X.CONTACT - 5);
  const ev = [];
  TR._.resolveFight(rs, TR.unit(rs, 'p1:F-L'), 'p2:F-L', ev);
  assert.ok(ev.some(e => e.t === 'fight'));
  assert.equal(isl.wear, 1);
  const tm = fresh(1);
  only(tm, ['p1:F-L', 'p2:F-L']);
  const ti = TR.island(tm, 'w');
  put(tm, 'p1:F-L', ti.x, ti.y - ti.r - 15); put(tm, 'p2:F-L', ti.x, ti.y - ti.r - 15 + X.CONTACT - 5);
  TR._.resolveFight(tm, TR.unit(tm, 'p1:F-L'), 'p2:F-L', []);
  assert.equal(ti.wear, 0);
});

test('wear: at wearMax the fort falls to rubble — the last blow scores wear.pts; rubble is never captured and scores no fort points', () => {
  const rs = rt();
  only(rs, ['p1:F-L', 'p2:F-L']);
  const isl = TR.island(rs, 'w');
  isl.owner = 'p2';
  const s0 = TR.score(rs, 'p1').total, f0 = TR.score(rs, 'p2').points.fort;
  assert.equal(f0, X.SCORE.fort.small);
  isl.wear = W.small - 1;
  const ev = [];
  TR._.wearFort(rs, isl, 'p1', 1, 'p1:F-L', ev);
  assert.equal(isl.rubble, true);
  const d = ev.find(e => e.t === 'fortDestroyed');
  assert.ok(d, 'fortDestroyed');
  assert.equal(d.side, 'p1'); assert.equal(d.cause, 'wear'); assert.equal(d.pts, W.pts.small);
  assert.equal(rs.stats.p1.razePts, W.pts.small);
  assert.equal(TR.score(rs, 'p1').points.razed, W.pts.small);
  assert.equal(TR.score(rs, 'p1').total, s0 + W.pts.small);
  assert.equal(TR.score(rs, 'p2').points.fort, 0, 'rubble scores no fort points');
  assert.deepEqual(isl.guards, { p1: 0, p2: 0 });
  // nothing left to capture: p1 standing in it does not start a capture
  put(rs, 'p1:F-L', isl.x, isl.y);
  TR._.updateCaptures(rs, []); rs.t += X.FORTS.captureMs + 100; TR._.updateCaptures(rs, []);
  assert.equal(isl.capture, null);
  assert.equal(isl.owner, 'p2');
  TR._.takeFort(rs, isl, 'p1', TR.unit(rs, 'p1:F-L'), false, []);
  assert.equal(isl.capture, null);
  // and no more wear on rubble
  const e1 = [];
  TR._.wearFort(rs, isl, 'p2', 1, 'p2:F-L', e1);
  assert.equal(e1.length, 0);
  // the castle: big / pts.big
  const big = TR.island(rs, 'big'); big.wear = W.big - W.stormW + 0.5;
  const e2 = [];
  TR._.wearFort(rs, big, 'p2', W.stormW, 'p2:F-L', e2);
  assert.equal(big.rubble, true);
  assert.equal(e2.find(e => e.t === 'fortDestroyed').pts, W.pts.big);
  assert.equal(TR.score(rs, 'p2').points.razed, W.pts.big);
});

test('wear: FORTS.wear.on false — no wear, forts stand; the state hash carries the wear', () => {
  withKnob(W, 'on', false, () => {
    const rs = rt(); const isl = TR.island(rs, 'w');
    TR._.wearFort(rs, isl, 'p1', 99, null, []);
    assert.equal(isl.wear, 0); assert.equal(isl.rubble, false);
  });
  const a = rt(), b = rt();
  assert.equal(TR.hash(a), TR.hash(b));
  TR.island(b, 'w').wear = 1;
  assert.notEqual(TR.hash(a), TR.hash(b));
});

test('push: «Атаковать» holding its fort push.ms pushes on to the lane tower (one garrison figure stays); «Захватить» pushes too; a losing lane, push.on false, «Держать» stay', () => {
  const rs = rt();
  const ids = ['p1:F-L', 'p1:F-CL', 'p1:H-L', 'p1:F-C', 'p1:F-CR'];
  only(rs, ids);
  ids.forEach(id => { TR.unit(rs, id).wing = 'L'; });
  const isl = TR.island(rs, 'w');
  isl.owner = 'p1'; isl.ownT = 0;
  put(rs, 'p1:F-L', isl.x, isl.y); put(rs, 'p1:F-CL', isl.x + 20, isl.y + 10); put(rs, 'p1:H-L', isl.x - 20, isl.y);
  put(rs, 'p1:F-C', isl.x + 30, isl.y - 30); put(rs, 'p1:F-CR', isl.x + 40, isl.y - 40);
  assert.ok(ids.length - 1 >= X.FLANK.push.min, 'enough melee figures besides the garrison to push');
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'attack' });
  rs.t = X.FLANK.push.ms - 100;
  assert.equal(TR._.pushTarget(rs, TR.unit(rs, 'p1:F-CL'), isl), null, 'not yet: the fort was just taken');
  rs.t = X.FLANK.push.ms + 100;
  const P = { a: TR._.pushTarget(rs, TR.unit(rs, 'p1:F-L'), isl), b: TR._.pushTarget(rs, TR.unit(rs, 'p1:F-CL'), isl), h: TR._.pushTarget(rs, TR.unit(rs, 'p1:H-L'), isl) };
  assert.equal(P.a, null, 'the garrison: the melee figure nearest the fort stays');
  assert.equal(P.b, 'tower:p2:L');
  assert.equal(P.h, 'tower:p2:L');
  const act = TR._.flankAction(rs, TR.unit(rs, 'p1:F-CL'));
  assert.ok(act && act.target === 'tower:p2:L', JSON.stringify(act));
  // a rubble fort: at once
  isl.ownT = rs.t; isl.rubble = true;
  assert.equal(TR._.pushTarget(rs, TR.unit(rs, 'p1:F-L'), isl), 'tower:p2:L', 'rubble keeps no garrison');
  isl.rubble = false; isl.ownT = 0;
  withKnob(X.FLANK.push, 'on', false, () => { assert.equal(TR._.pushTarget(rs, TR.unit(rs, 'p1:F-CL'), isl), null); });
  withKnob(X.FLANK.push, 'ratio', 99, () => { assert.equal(TR._.pushTarget(rs, TR.unit(rs, 'p1:F-CL'), isl), null, 'a lane that is not strong enough holds'); });
  withKnob(X.FLANK.push, 'min', ids.length, () => { assert.equal(TR._.pushTarget(rs, TR.unit(rs, 'p1:F-CL'), isl), null, 'too few to push: the lane waits'); });
  // owner: «Захватить» takes the fort first and then pushes on too — only «Держать» / «Отступить» stay put
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'capture' });
  const ca = TR._.flankAction(rs, TR.unit(rs, 'p1:F-CL'));
  assert.ok(ca && ca.target === 'tower:p2:L', '«Захватить» pushes on after the fort: ' + JSON.stringify(ca));
  assert.equal(TR._.flankAction(rs, TR.unit(rs, 'p1:F-L')).kind === 'march', false, 'its garrison stays in the fort');
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold' });
  const ha = TR._.flankAction(rs, TR.unit(rs, 'p1:F-CL'));
  assert.ok(!ha || ha.target !== 'tower:p2:L', '«Держать» stays put: ' + JSON.stringify(ha));
});

test('AI v AI (veteran mirror): the troops get past the fort line, both sides reach the enemy back third and hit enemy structures; the centre is not where everyone stands', () => {
  const recs = [1, 7920, 15839, 23758].map(seed => SIM.play(seed, 'veteran', 'veteran', {}));
  let reach = 0, hit = 0, n = 0, centre = 0;
  recs.forEach(r => {
    const p = r.push;
    if (p.reach.p1 && p.reach.p2) reach++;
    if (p.sHits.p1 > 0 && p.sHits.p2 > 0) hit++;
    n += p.n; centre += p.centre;
  });
  assert.ok(reach >= 3, 'both sides reach the enemy back third in most matches: ' + reach + ' / 4');
  assert.ok(hit >= 3, 'both sides hit an enemy structure in most matches: ' + hit + ' / 4');
  assert.ok(centre / n <= 0.35, 'figures within 120 of the centre line: ' + Math.round(centre / n * 100) + ' %');
});

test('merge with the voice commands: «дальше» (storm) goes for the enemy structure past an own / razed fort; shift / help still skip a gold carrier with GOLD.on false', () => {
  const rs = rt();
  TR.island(rs, 'w').owner = 'p1';
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'storm' });
  assert.equal(rs.flank.p1.L.objective, 'tower:p2:L');
  TR.island(rs, 'big').rubble = true;
  ok(rs, { kind: 'flank', side: 'p1', lane: 'C', cmd: 'storm' });
  assert.equal(rs.flank.p1.C.objective, 'tower:p2:L', 'HQ FIX: the Ставка is shielded while both towers stand — a tower first');
  assert.equal(X.GOLD.on, false);
  for (const cmd of ['shift', 'help']) {
    const r = rt();
    const c = TR.unit(r, 'p1:H-L'); c.gold = 1; c.order = { kind: 'home', to: { x: 100, y: 20 } };
    const ev = ok(r, Object.assign({ kind: 'flank', side: 'p1', lane: 'L', cmd }, cmd === 'shift' ? { to: 'C' } : {}));
    const h = ev.find(e => e.t === cmd);
    assert.ok(h, cmd + ' event');
    assert.ok(h.ids.indexOf('p1:H-L') < 0, cmd + ': the gold carrier keeps hauling');
  }
});
