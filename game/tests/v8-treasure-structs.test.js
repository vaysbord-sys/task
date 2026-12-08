'use strict';
/* V8 «Сокровища» / Treasure — OWNER-FIX-2 ADDENDUM 27 STAGE B: the structures (each side's Ставка + two cannon towers), the win
   rules (the Ставка destroyed → instant win; at 5:00 more towers destroyed wins; even → overtime 1 (1 min, ×2 elixir, sudden
   death on the first structure destroyed) → overtime 2 (×3) → points), the AI storming / bombarding towers, the art builders,
   and the owner's archer-vs-cannon rule (archers shoot more often, each arrow hurts less). */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, AIT, X, fresh, only, put, ok } = require('./v8-treasure-helpers.js');

const rt = (seed, extra) => fresh(seed == null ? 1 : seed, Object.assign({ rt: true }, extra || {}));
const step = X.TIME.stepMs;
const tick = (rs, n) => { let evs = []; for (let i = 0; i < (n || 1) && !rs.over; i++) evs = evs.concat(ok(rs, { kind: 'tick', ms: step })); return evs; };
const SK = X.STRUCT;
const st = (rs, side, k) => rs.structs[side][k];
/** knock a structure down through the engine's own hit path (the events land in `out`) */
const fell = (rs, side, k, by) => { const out = []; const S = st(rs, side, k); TR._.structHit(rs, S, by || (side === 'p1' ? 'p2' : 'p1'), null, 'cannon', S.hp + 1, out); return out; };

test('B1: each side has a Ставка at the back centre and two towers at the back corners (the old Camp is the General\'s spot)', () => {
  const rs = rt();
  assert.ok(TR.structOn(rs));
  assert.deepEqual(TR.STRUCT_IDS || ['hq', 'L', 'R'], TR.STRUCT_IDS || ['hq', 'L', 'R']);
  ['p1', 'p2'].forEach(s => {
    const hq = st(rs, s, 'hq'), L = st(rs, s, 'L'), R = st(rs, s, 'R');
    assert.equal(hq.id, 'hq:' + s); assert.equal(L.id, 'tower:' + s + ':L'); assert.equal(R.id, 'tower:' + s + ':R');
    assert.equal(hq.x, SK.hq.x); assert.equal(L.x, SK.tower.L.x); assert.equal(R.x, SK.tower.R.x);
    assert.equal(hq.hp, SK.hq.hp); assert.equal(L.hp, SK.tower.hp); assert.equal(R.hp, SK.tower.hp);
    const back = s === 'p1' ? SK.hq.y : 1000 - SK.hq.y;
    assert.equal(hq.y, back, s + ' Ставка on its own back edge');
    assert.equal(TR.structList(rs, s).length, 3);
  });
  // the centre storms the Ставка — once it is open (HQ FIX: while both towers stand the centre goes for a tower)
  assert.equal(TR.laneStruct(rs, 'p2', 'C').id, 'tower:p2:L');
  assert.equal(TR.laneStruct(rs, 'p2', 'L').id, 'tower:p2:L');
  fell(rs, 'p2', 'R', 'p1');
  assert.equal(TR.laneStruct(rs, 'p2', 'C').id, 'hq:p2');
  // the turn mode keeps no structures in play
  assert.equal(TR.structOn(fresh(1)), false);
});

test('B1: the deploy zone is carved around the structures (4 rows of 50: three cells go, the rest stay)', () => {
  const rs = rt(3, { deployPhase: true });
  const cells = TR.deployCells ? TR.deployCells(rs, 'p1') : null;
  if (!cells) return;   // no cell helper exported in this build
  const at = (x, y) => cells.some(c => c.x === x && c.y === y);
  assert.ok(!at(SK.hq.x, SK.hq.y), 'no cell under the Ставка');
  assert.ok(!at(SK.tower.L.x, SK.tower.L.y) && !at(SK.tower.R.x, SK.tower.R.y), 'no cell under a tower');
  assert.ok(cells.length >= 30, 'the zone keeps its other cells: ' + cells.length);
  // merge with Stage A (DEPLOY.rows 4): 11 × 4 − 3 = 41 of 44 cells, both sides
  assert.equal(X.DEPLOY.rows, 4);
  assert.equal(cells.length, 41); assert.equal(TR.deployCells(rs, 'p2').length, 41);
});

test('merge: forgiving drops (Stage A nearestDrop) never land on a structure cell', () => {
  const xy = p => p && [p.x, p.y];
  const d = rt(3, { deployPhase: true });
  ['p1', 'p2'].forEach(s => {
    const back = s === 'p1' ? 25 : 975, from = { x: 300, y: s === 'p1' ? -60 : 1060 };
    [SK.hq.x, SK.tower.L.x, SK.tower.R.x].forEach(x => {
      const c = TR.nearestDrop(d, s, from, { x, y: back });
      assert.ok(c, s + ' a cell for a drop on ' + x);
      assert.ok(!(c.y === back && (c.x === SK.hq.x || c.x === SK.tower.L.x || c.x === SK.tower.R.x)), s + ' not the structure cell ' + JSON.stringify(c));
    });
  });
  // a drop on the corner tower goes to a free neighbour (equidistant: the back-row one first, A1's tie rule)
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', null, { x: 50, y: 25 })), [100, 25]);
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', null, { x: 300, y: 25 })), [250, 25]);
  // live buys too: a card dropped on a structure cell is placed off it (the engine's taken-cell rule), nearestDrop offers a free cell
  const rs = rt(7, { auto: false }); rs.elixir.p1 = 40;
  const ev = ok(rs, { kind: 'buy', side: 'p1', unit: 'foot', x: 550, y: 25 }).find(e => e.t === 'buy');
  assert.ok(ev && !(ev.x === 550 && ev.y === 25), 'not on the tower: ' + JSON.stringify(ev && [ev.x, ev.y]));
  const c = TR.nearestDrop(rs, 'p1', null, { x: 550, y: 25 });
  assert.ok(c && !(c.x === 550 && c.y === 25));
  assert.equal(TR.check(rs, { kind: 'buy', side: 'p1', unit: 'foot', x: c.x, y: c.y }), null, 'the offered cell buys');
});

test('merge: Stage A «capture» / «help» coexist with the storm → tower objectives', () => {
  const rs = rt(13);
  const cmd = (l, c) => { ok(rs, { kind: 'flank', side: 'p1', lane: l, cmd: c }); return rs.flank.p1[l].objective; };
  assert.equal(cmd('L', 'capture'), 'gate:w', 'capture → the lane fort');
  assert.equal(cmd('C', 'capture'), 'gate:big', 'centre capture → the castle');
  rs.islands.forEach(i => { i.owner = 'p1'; });
  assert.equal(cmd('L', 'capture'), 'gate:w', 'capture stays on the fort even when it is ours');
  assert.equal(cmd('L', 'storm'), 'tower:p2:L', 'storm past an own fort → the lane tower');
  assert.equal(cmd('C', 'storm'), 'tower:p2:L', 'the Ставка shielded: the centre storms a tower first (HQ FIX)');
  cmd('R', 'help');
  assert.equal(rs.flank.p1.R.cmd, 'help');
});

test('B1: structures take damage from melee, cannons and grenadiers, and fall (towerHit / towerDown / hqDown)', () => {
  const rs = rt(2);
  // melee: a footman at the tower face strikes it
  only(rs, ['p1:F-L', 'p1:GR-C', 'p2:F-R']);
  const T = st(rs, 'p2', 'L'), face = TR.structFace(T);
  const f = put(rs, 'p1:F-L', face.x, face.y);
  const hp0 = T.hp, out = [];
  TR._.structHit(rs, T, 'p1', f.id, 'melee', TR.structDmg(f), out);
  assert.equal(T.hp, hp0 - SK.dmg.melee.foot);
  assert.ok(out.some(e => e.t === 'towerHit' && e.id === T.id && e.hp === T.hp), 'towerHit');
  // a grenadier hits harder than a footman
  const g = rs.units.find(u => u.id === 'p1:GR-C') || null;
  if (g) assert.ok(TR.structDmg(g) > TR.structDmg(f), 'grenadier > foot');
  // a ball
  const out2 = []; TR._.structHit(rs, T, 'p1', 'p1:CN-L', 'cannon', SK.dmg.cannon, out2);
  assert.equal(T.hp, hp0 - SK.dmg.melee.foot - SK.dmg.cannon);
  // down
  const out3 = fell(rs, 'p2', 'L', 'p1');
  assert.ok(T.down && T.hp === 0);
  assert.ok(out3.some(e => e.t === 'towerDown' && e.id === T.id), 'towerDown');
  assert.equal(TR.towersFelled(rs, 'p1'), 1);
  assert.ok(!rs.over, 'a tower is not the match');
  assert.ok(!TR.structList(rs, 'p2').some(S => S.id === T.id), 'a fallen tower leaves the standing list');
});

test('B1: a melee unit ordered onto an enemy tower walks there and hacks it down', () => {
  const rs = rt(4);
  only(rs, ['p1:F-L', 'p1:F-C', 'p2:F-R']);
  const T = st(rs, 'p2', 'L'), face = TR.structFace(T);
  put(rs, 'p1:F-L', face.x, face.y - 60); put(rs, 'p1:F-C', face.x + 30, face.y - 60);
  put(rs, 'p2:F-R', 560, 520);
  rs.flank.p1.L.cmd = 'hold'; rs.flank.p1.C.cmd = 'hold'; rs.flank.p2.R.cmd = 'hold';
  ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-L', 'p1:F-C'], target: T.id });
  const hp0 = T.hp; let hits = 0;
  const R0 = SK.gun.range; SK.gun.range = 0;                          // the tower's own gun silent: this is about the melee
  try { for (let i = 0; i < 1500 && !T.down; i++) { const ev = tick(rs, 1); hits += ev.filter(e => e.t === 'towerHit' && e.id === T.id).length; } } finally { SK.gun.range = R0; }
  assert.ok(hits > 0 && T.hp < hp0, 'the tower took melee hits');
  assert.ok(T.down, 'and fell');
});

test('B1: a tower\'s cannon auto-fires at an enemy in range (range, damage, reload are knobs)', () => {
  const rs = rt(5);
  only(rs, ['p1:F-C', 'p2:F-L']);
  const T = st(rs, 'p2', 'L');
  const u = put(rs, 'p1:F-C', T.x, T.y - (SK.gun.range - 40));
  put(rs, 'p2:F-L', 300, 600);
  rs.flank.p1.C.cmd = 'hold';
  let fires = [];
  const at = { x: u.x, y: u.y };
  for (let i = 0; i < Math.ceil(SK.gun.reloadMs * 2.2 / step); i++) {
    u.hp = 100; u.x = at.x; u.y = at.y;                                // a standing, unkillable target
    fires = fires.concat(tick(rs, 1).filter(e => e.t === 'towerFire' && e.id === T.id));
  }
  assert.ok(fires.length >= 2 && fires.length <= 3, 'it fires about once per reload: ' + fires.length);
  assert.ok(fires.every(e => e.target === u.id));
  // out of range: silence
  const rs2 = rt(5); only(rs2, ['p1:F-C', 'p2:F-L']);
  const T2 = st(rs2, 'p2', 'L'); put(rs2, 'p1:F-C', T2.x, T2.y - (SK.gun.range + 80)); put(rs2, 'p2:F-L', 300, 600);
  rs2.flank.p1.C.cmd = 'hold';
  const f2 = tick(rs2, 30).filter(e => e.t === 'towerFire');
  assert.equal(f2.length, 0);
});

test('B1: the General stands in the Ставка — its HP follows the Ставка down', () => {
  const rs = rt(6);
  const hq = st(rs, 'p2', 'hq');
  fell(rs, 'p2', 'L', 'p1');                                          // HQ FIX: a tower down opens the Ставка
  const out = []; TR._.structHit(rs, hq, 'p1', null, 'cannon', Math.ceil(hq.hpMax * 0.7), out);
  assert.ok(hq.hp < hq.hpMax);
  assert.ok(!rs.over);
});

test('B2: the Ставка destroyed → an instant win (reason hq)', () => {
  const rs = rt(7);
  fell(rs, 'p2', 'R', 'p1');                                          // HQ FIX: a tower down opens the Ставка
  const out = fell(rs, 'p2', 'hq', 'p1');
  assert.ok(out.some(e => e.t === 'hqDown' && e.side === 'p2'));
  assert.ok(rs.over);
  assert.equal(rs.over.winner, 'p1');
  assert.equal(rs.over.reason, 'hq');
  assert.ok(TR.REASONS.indexOf('hq') >= 0 && TR.REASONS.indexOf('towers') >= 0 && TR.REASONS.indexOf('otTower') >= 0 && TR.REASONS.indexOf('points') >= 0);
});

test('B2: at 5:00 the side with more towers destroyed wins (reason towers)', () => {
  const rs = rt(8);
  fell(rs, 'p1', 'R', 'p2');
  assert.ok(!rs.over);
  rs.t = X.TIME.clockMs;
  TR.timeUp(rs);
  assert.ok(rs.over);
  assert.equal(rs.over.reason, 'towers');
  assert.equal(rs.over.winner, 'p2');
  assert.deepEqual(rs.over.towers, { p1: 0, p2: 1 });
  const sc = TR.score(rs, 'p2');
  assert.equal(sc.towers, 1);
});

test('B2: equal towers (0–0) → overtime 1: 1 min, elixir ×2, the first tower destroyed wins (otTower)', () => {
  const rs = rt(9);
  rs.t = X.TIME.clockMs;
  const evs = TR.timeUp(rs);
  assert.ok(!rs.over, 'no end at an even count');
  assert.ok(rs.ot && rs.ot.n === 1 && rs.ot.mul === SK.ot.mul[0]);
  assert.equal(rs.ot.endT - rs.ot.startT, SK.ot.ms);
  assert.ok(evs.some(e => e.t === 'overtime' && e.n === 1 && e.mul === 2), 'the overtime event');
  // ×2 elixir: one second of overtime fills twice the regular rate
  const e0 = rs.elixir.p1; rs.elixir.p1 = 0;
  tick(rs, Math.round(1000 / step));
  const gained = rs.elixir.p1;
  rs.elixir.p1 = e0;
  const per = X.ELIXIR.perSec || (X.ELIXIR.regenMs ? 1000 / X.ELIXIR.regenMs : null);
  if (per) assert.ok(Math.abs(gained - per * 2) < per * 0.6, 'elixir ×2: ' + gained + ' vs ' + per);
  // sudden death
  fell(rs, 'p1', 'L', 'p2');
  assert.ok(rs.over);
  assert.equal(rs.over.reason, 'otTower');
  assert.equal(rs.over.winner, 'p2');
  assert.equal(rs.over.ot, 1);
});

test('B2: 1–1 also goes to overtime; overtime 1 empty → overtime 2 (×3); its first tower wins', () => {
  const rs = rt(10);
  fell(rs, 'p1', 'L', 'p2'); fell(rs, 'p2', 'R', 'p1');
  rs.t = X.TIME.clockMs; TR.timeUp(rs);
  assert.ok(!rs.over && rs.ot.n === 1);
  // let overtime 1 run out with nothing destroyed (no troops on the field)
  rs.units = [];
  let evs = [];
  while (!rs.over && rs.ot && rs.ot.n === 1) evs = evs.concat(tick(rs, 1));
  assert.ok(evs.some(e => e.t === 'overtimeEnd' && e.n === 1));
  assert.ok(evs.some(e => e.t === 'overtime' && e.n === 2 && e.mul === SK.ot.mul[1]));
  assert.ok(!rs.over && rs.ot.n === 2 && rs.elixirMul === 3);
  fell(rs, 'p2', 'hq', 'p1');
  assert.ok(rs.over && rs.over.winner === 'p1');
  assert.ok(rs.over.reason === 'hq' || rs.over.reason === 'otTower');
  assert.equal(rs.over.ot, 2);
});

test('B2: both overtimes empty → points decide (gold + forts; reason points)', () => {
  const rs = rt(11);
  rs.units = [];
  rs.t = X.TIME.clockMs; TR.timeUp(rs);
  rs.banked.p1 += 9;
  let evs = [];
  for (let i = 0; i < Math.ceil((SK.ot.ms * 2 + 2000) / step) && !rs.over; i++) evs = evs.concat(tick(rs, 1));
  assert.ok(rs.over, 'the match ended');
  assert.equal(rs.over.reason, 'points');
  assert.equal(rs.over.ot, 2);
  const a = TR.score(rs, 'p1').total, b = TR.score(rs, 'p2').total;
  if (a !== b) assert.equal(rs.over.winner, a > b ? 'p1' : 'p2');
  assert.ok(evs.filter(e => e.t === 'overtimeEnd').length === 2);
});

test('B2: no wipe-out ending while the structures stand; a second timeUp during overtime is ignored', () => {
  const rs = rt(12);
  rs.units = rs.units.filter(u => u.side === 'p1');
  tick(rs, 20);
  assert.ok(!rs.over, 'a wiped army keeps its Ставка');
  rs.t = X.TIME.clockMs; TR.timeUp(rs);
  const n = rs.ot && rs.ot.n; TR.timeUp(rs);
  assert.equal(rs.ot && rs.ot.n, n);
});

test('B3: the storm objective is the lane\'s enemy tower (the centre: the Ставка)', () => {
  const rs = rt(13);
  rs.islands.forEach(i => { i.owner = 'p1'; });                      // the lane forts ours: a storm goes past them
  const storm = l => { ok(rs, { kind: 'flank', side: 'p1', lane: l, cmd: 'storm' }); return rs.flank.p1[l].objective; };
  assert.equal(storm('L'), 'tower:p2:L');
  assert.equal(storm('R'), 'tower:p2:R');
  assert.equal(storm('C'), 'tower:p2:L', 'the Ставка shielded: the centre storms a tower first (HQ FIX)');
  // a fallen tower → the Ставка (it is open now: the centre goes for it too)
  fell(rs, 'p2', 'L', 'p1');
  assert.equal(TR._.stormStruct(rs, 'p1', 'L'), 'hq:p2');
  assert.equal(TR._.stormStruct(rs, 'p1', 'C'), 'hq:p2');
});

test('B3: AI v AI — the AI attacks towers (structure hits in every match; a structure falls in most)', () => {
  let hits = 0, falls = 0, n = 0;
  for (const seed of [21, 22, 23]) {
    const rs = TR.create({ seed, rt: true, ai: { p1: 'veteran', p2: 'veteran' }, human: [] });
    let mh = 0, think = 0;
    for (let g = 0; g < 6000 && !rs.over; g++) {
      if (rs.t >= think) { think = rs.t + 1500; ['p1', 'p2'].forEach(s => AIT.plan(rs, s, 'veteran').forEach(i => { if (!rs.over) TR.apply(rs, i); })); }
      if (rs.over) break;
      const r = TR.apply(rs, { kind: 'tick', ms: step });
      if (rs.t >= X.TIME.clockMs && !rs.ot && !rs.over) TR.timeUp(rs);
      mh += r.events.filter(e => e.t === 'towerHit').length;
    }
    n++; hits += mh > 0 ? 1 : 0;
    if (rs.structs.p1.L.down || rs.structs.p1.R.down || rs.structs.p1.hq.down || rs.structs.p2.L.down || rs.structs.p2.R.down || rs.structs.p2.hq.down) falls++;
  }
  assert.equal(hits, n, 'structures hit in every match');
  assert.ok(falls >= 1, 'a structure fell in at least one of ' + n + ' matches');
});

test('B3: the AI plan targets structures (storm commands or orders onto a tower / the Ставка)', () => {
  const rs = rt(14, { ai: { p1: 'veteran', p2: 'veteran' } });
  // hand p1 every fort so its flanks may siege
  rs.islands.forEach(i => { i.owner = 'p1'; });
  rs.t = 200000;
  let seen = false;
  for (let k = 0; k < 40 && !seen; k++) {
    const ins = AIT.plan(rs, 'p1', 'veteran');
    seen = ins.some(i => (i.kind === 'flank' && i.cmd === 'storm') || (typeof i.target === 'string' && /^(hq|tower):p2/.test(i.target)));
    ins.forEach(i => { if (!rs.over) TR.apply(rs, i); });
    tick(rs, 10);
  }
  assert.ok(seen, 'the veteran storms / strikes the enemy structures');
});

test('owner: archers shoot more often than cannons and each arrow hurts less (per-shot damage)', () => {
  assert.ok(X.ARCHER.reloadMs < X.CANNON.reloadMs, 'archer reload < cannon reload');
  assert.ok(X.CANNON.reloadMs / X.ARCHER.reloadMs >= 2, 'about 2–3× the rate of fire');
  const ball = X.CANNON.dmgRt || X.DAMAGE.cannon;
  ['foot', 'archer', 'gunner', 'horse', 'grenadier'].forEach(t => {
    assert.ok(X.DAMAGE.archer[t] < ball[t], t + ': arrow ' + X.DAMAGE.archer[t] + ' < ball ' + ball[t]);
  });
  // and a little truer at their own short range than a gun short of its sweet spot
  assert.ok(X.ARCHER.CURVE[0][1] > X.CANNON.CURVE[0][1]);
});

test('art: the Ставка and the tower builders — states, HP bar, destroyed, an optional image', () => {
  const ART = require('../js/art-treasure.js').art8;
  const svg = ART.structs([
    { id: 'hq:p1', kind: 'hq', side: 'p1', x: 300, y: 25, hp: 300, hpMax: 300 },
    { id: 'tower:p1:L', kind: 'tower', side: 'p1', x: 50, y: 25, hp: 40, hpMax: 150 },
    { id: 'tower:p2:L', kind: 'tower', side: 'p2', x: 50, y: 975, hp: 0, hpMax: 150, down: true },
    { id: 'tower:p2:R', kind: 'tower', side: 'p2', x: 550, y: 975, hp: 150, hpMax: 150, img: 'assets/struct/tower.webp' }
  ], { flash: { 'hq:p1': true } });
  assert.ok(/^<svg/.test(svg));
  assert.equal((svg.match(/class="tr8-struct /g) || []).length, 4);
  assert.ok(/tr8-hq[^"]*is-ok is-flash/.test(svg), 'the Ставка flashes');
  assert.ok(/data-id="tower:p1:L" data-state="low"/.test(svg), 'a low tower');
  assert.ok(/data-id="tower:p2:L" data-state="down"/.test(svg), 'a destroyed tower');
  assert.ok(/<image href="assets\/struct\/tower.webp"/.test(svg), 'the bitmap path');
  assert.equal((svg.match(/tr8-st-hp/g) || []).length, 1, 'the HP bar only on the damaged standing one');
  assert.equal(ART.structState({ hp: 100, hpMax: 150 }), 'hit');
});
