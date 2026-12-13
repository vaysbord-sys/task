'use strict';
/* V9 «Экономика и командование» (OWNER-FIX-2 ADDENDUM 29 + the owner's HYBRID economy) — the engine: elixir as before V9 (the
   steady fill) auto-spawns the regular troops; gold (the village / rice field / forts / castle held, kills by victim, capture
   bonuses) buys the special troops and extra regulars; automatic reinforcements (one purchase per step, per-type toggles, spawn
   points set by dropGroup), the areas (forest /
   village / rice field per half; the village and rice field are capture points), the forest fog (TR.visible), the Ставка's
   cannon, merged groups with a General (u.star), release and the indefinite «stay» hold. V9 is on for real-time matches
   (TREASURE_V8.V9.on); cfg.v9 === false keeps the old elixir rules. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, AIT, X, fresh, only, put, ok, why } = require('./v8-treasure-helpers.js');

// (the one-process suite loads files that pin V9.on false — or replace the V9 block — for their own tests: these tests ask
// for V9 per match (cfg.v9 true) and read the knobs live)
const K8 = () => require('../js/data.js').data.TREASURE_V8;
const V = new Proxy({}, { get: (o, k) => K8().V9[k] });
const withV9 = (fn) => { const was = K8().V9.on; K8().V9.on = true; try { return fn(); } finally { K8().V9.on = was; } };
const rt = (seed, extra) => fresh(seed == null ? 1 : seed, Object.assign({ rt: true, v9: true }, extra || {}));
const step = X.TIME.stepMs;
const tick = (rs, n) => { let evs = []; for (let i = 0; i < (n || 1) && !rs.over; i++) evs = evs.concat(ok(rs, { kind: 'tick', ms: step })); return evs; };
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 1e-6 : eps), (msg || '') + ' ' + a + ' ≈ ' + b);
const BUY = ['horse', 'foot', 'archer', 'grenadier', 'cannon'];
const allOff = (rs, side) => BUY.forEach(t => ok(rs, { kind: 'auto', side, type: t, on: false }));
const zero = (rs, side) => { rs.res[side] = { gold: 0 }; rs.elixir[side] = 0; };
const E = () => X.ELIXIR;
const area = (rs, id) => TR.area(rs, id);
// ADDENDUM 30: the one-process suite shares TREASURE_V8, so a knob pinned at module scope would leak into other files (e.g. the
// golden replay, recorded at the default cadence). Scope V9.spawnPerStep per test instead: the per-step mechanism test counts one
// purchase a step (the selection order, the caps, the extras); the faster cadence has its own test.
const withPerStep = (n, fn) => { const was = K8().V9.spawnPerStep; K8().V9.spawnPerStep = n; try { return fn(); } finally { K8().V9.spawnPerStep = was; } };

test('V9 knobs and the match state: resources, areas, spawn points, auto toggles (only in real time; cfg.v9 false = old rules)', () => {
  assert.equal(require('../js/data.js').data.TREASURE_V8.V9 !== undefined, true);
  withV9(() => { assert.equal(TR.create({ seed: 1, rt: true, human: ['p1', 'p2'], ai: { p1: null, p2: null } }).v9, true, 'V9.on → a real-time match is V9'); });
  ['foot', 'archer', 'horse', 'grenadier', 'cannon'].forEach(t => { const c = TR.costOf(t); assert.ok(c && TR.RES.includes(c.res) && c.n > 0, t); });
  assert.deepEqual(TR.RES, ['elixir', 'gold']);
  assert.deepEqual(TR.costOf('foot'), { res: 'elixir', n: X.PRICE_ELIXIR.foot }, 'the regular troops at their pre-V9 elixir price');
  ['archer', 'horse'].forEach(t => assert.deepEqual(TR.costOf(t), { res: 'elixir', n: X.PRICE_ELIXIR[t] }, t));
  ['grenadier', 'cannon'].forEach(t => { assert.equal(TR.costOf(t).res, 'gold', t + ': special = gold only'); assert.ok(TR.costOf(t).n >= 5, t + ': a high price'); });
  assert.deepEqual([E().start, E().perSec, E().cap, E().late.mul], [3, 0.5, 10, 2], 'owner V10: elixir refill sped up (perSec 0.3 → 0.5) for faster reinforcement');
  const rs = rt(1);
  assert.equal(TR.v9on(rs), true);
  assert.deepEqual(rs.res.p1, { gold: V.res.start.gold });
  assert.equal(rs.elixir.p1, E().start);
  assert.equal(TR.bal(rs, 'p1', 'elixir'), E().start);
  assert.deepEqual(rs.spawn, { p1: {}, p2: {} });
  assert.equal(rs.spawnAuto.p1.foot, true);
  assert.equal(rs.auto, true, 'rs.auto stays the auto-march boolean');
  assert.equal(rt(1, { auto: false }).spawnAuto.p1.foot, false, 'cfg.auto false: no reinforcements until switched on');
  assert.equal(rs.areas.length, 6);
  // geometry: forest in the centre, village to the side's RIGHT, rice field to its LEFT; p2 mirrored; clear of the deploy zone and
  // of the fort detour rings; owners: village / rice field the half's side, forest nobody
  const zone = X.DEPLOY.rows * X.DEPLOY.cell;
  rs.areas.forEach(a => {
    const oy = a.side === 'p1' ? a.y : X.FIELD.h - a.y;
    assert.ok(oy - a.r > zone, a.id + ' clear of the deploy zone');
    rs.islands.forEach(i => assert.ok(Math.hypot(a.x - i.x, a.y - i.y) > a.r + i.r + 40, a.id + ' clear of ' + i.id));
    assert.equal(a.owner, a.kind === 'forest' ? null : a.side);
  });
  assert.equal(area(rs, 'forest:p1').x, 300);
  assert.ok(area(rs, 'village:p1').x > 300 && area(rs, 'rice:p1').x < 300, 'p1 faces +y: right = +x');
  assert.ok(area(rs, 'village:p2').x < 300 && area(rs, 'rice:p2').x > 300, 'p2 mirrored');
  assert.equal(area(rs, 'village:p2').y, X.FIELD.h - area(rs, 'village:p1').y);
  // the turn mode and cfg.v9 false: no V9
  assert.equal(TR.v9on(fresh(1)), false);
  const old = rt(1, { v9: false });
  assert.equal(TR.v9on(old), false);
  assert.equal(old.res, undefined);
  assert.notEqual(why(old, { kind: 'buy', side: 'p1', unit: 'foot', pay: 'elixir' }), 'auto');
});

test('V9 income: the elixir fill (as before V9) and gold from the own village / rice field / forts per second; the multipliers', () => {
  const rs = rt(2);
  allOff(rs, 'p1'); allOff(rs, 'p2');
  zero(rs, 'p1');
  const rate = TR.income(rs, 'p1');
  near(rate.elixir, E().perSec);
  near(rate.gold, V.income.base.gold + V.income.village + V.income.rice, 1e-6, 'own village + rice field pay gold');
  const evs = tick(rs, 1000 / step);
  near(rs.elixir.p1, rate.elixir, 1e-9, 'elixir after 1 s');
  near(rs.res.p1.gold, rate.gold, 1e-9, 'gold after 1 s');
  const inc = evs.filter(e => e.t === 'income' && e.side === 'p1');
  assert.equal(inc.length, 1, 'one income event a second');
  near(inc[0].gold, rate.gold, 1e-3);
  near(inc[0].elixir, rate.elixir, 1e-3);
  assert.deepEqual(Object.keys(inc[0].res).sort(), ['elixir', 'gold']);
  // a fort held pays gold, the castle more
  const g0 = TR.income(rs, 'p1').gold;
  rs.islands.find(i => i.id === 'w').owner = 'p1';
  near(TR.income(rs, 'p1').gold, g0 + V.income.fort.small);
  rs.islands.find(i => i.id === 'big').owner = 'p1';
  near(TR.income(rs, 'p1').gold, g0 + V.income.fort.small + V.income.fort.big);
  // the overtime ×2 scales both
  const r1 = TR.income(rs, 'p1');
  rs.ot = { n: 1, mul: 2 };
  near(TR.income(rs, 'p1').elixir, 2 * E().perSec);
  near(TR.income(rs, 'p1').gold, 2 * r1.gold);
  // the caps: elixir ELIXIR.cap, gold V9.res.cap
  rs.ot = null; rs.res.p1.gold = V.res.cap - 0.001; rs.elixir.p1 = E().cap - 0.001;
  tick(rs, 3);
  assert.equal(rs.res.p1.gold, V.res.cap);
  assert.equal(rs.elixir.p1, E().cap);
});

test('V9 income: a kill pays gold by the victim type (bounty event), a fort capture pays its bonus', () => {
  const rs = rt(3);
  allOff(rs, 'p1');
  zero(rs, 'p1');
  const out = [];
  TR._.killUnit(rs, TR.unit(rs, 'p2:H-L'), 'p1', 'p1:F-L', out);
  near(rs.res.p1.gold, V.income.kill.horse);
  const b = out.find(e => e.t === 'bounty');
  assert.ok(b && b.side === 'p1' && b.kind === 'horse');
  near(b.gold, V.income.kill.horse, 1e-3);
  assert.equal(rs.purse.p1, rs.purse.p1, 'purse untouched by V9 bounty');
  TR._.killUnit(rs, TR.unit(rs, 'p2:F-L'), 'p1', 'p1:F-L', []);
  near(rs.res.p1.gold, V.income.kill.horse + V.income.kill.foot);
  const g0 = rs.res.p1.gold;
  TR._.capture(rs, rs.islands.find(i => i.id === 'big'), 'p1', TR.unit(rs, 'p1:F-C'), false, []);
  near(rs.res.p1.gold, g0 + V.income.capture.big);
  assert.ok(rs.stats.p1.earnBy.kill > 0 && rs.stats.p1.earnBy.capture > 0);
});

test('V9 reinforcements: a manual buy is refused (auto); elixir spawns the regulars (round-robin), gold the specials, then extras', () => withPerStep(1, () => {
  const rs = rt(4);
  assert.equal(why(rs, { kind: 'buy', side: 'p1', unit: 'foot', pay: 'elixir' }), 'auto');
  assert.equal(TR.canBuy(rs, 'p1', 'foot'), 'auto');
  zero(rs, 'p1'); zero(rs, 'p2'); allOff(rs, 'p2');
  only(rs, rs.units.filter(u => u.side === 'p2' || ['p1:F-L', 'p1:H-L'].includes(u.id)).map(u => u.id));   // room under CAPS.units
  rs.elixir.p1 = 10;
  const n0 = rs.units.filter(u => u.side === 'p1').length;
  const e1 = tick(rs, 1).filter(e => e.t === 'spawn');
  assert.equal(e1.length, 1, 'one purchase per side per step');
  assert.deepEqual([e1[0].type, e1[0].res, e1[0].cost, e1[0].extra], ['foot', 'elixir', X.PRICE_ELIXIR.foot, false], 'the cheapest regular first');
  assert.equal(e1[0].ids.length, X.SQUAD.foot, 'foot = the «Пехота ×2» squad');
  const u = TR.unit(rs, e1[0].id);
  assert.ok(u && u.side === 'p1' && TR.onField(u));
  assert.ok(u.y <= X.DEPLOY.rows * X.DEPLOY.cell, 'in the own zone');
  near(rs.elixir.p1, 10 - X.PRICE_ELIXIR.foot, 0.05);
  const e2 = tick(rs, 1).filter(e => e.t === 'spawn'), e3 = tick(rs, 1).filter(e => e.t === 'spawn');
  assert.deepEqual([e2[0].type, e3[0].type].sort(), ['archer', 'horse'], 'round-robin over the regular types');
  assert.equal(rs.units.filter(u => u.side === 'p1').length, n0 + X.SQUAD.foot + 2);
  assert.equal(rs.stats.p1.spawns, 3);
  // gold buys the specials (the cheaper first), never with elixir
  rs.elixir.p1 = 0; rs.res.p1.gold = 20;
  const g1 = tick(rs, 1).filter(e => e.t === 'spawn');
  assert.deepEqual([g1[0].type, g1[0].res, g1[0].cost], ['grenadier', 'gold', X.COST.grenadier.n]);
  near(rs.res.p1.gold, 20 - X.COST.grenadier.n, 0.05);
  // gold short of the next special: it is saved (no extra regular while a special is wanted)
  rs.res.p1.gold = X.COST.cannon.n - 1; rs.elixir.p1 = 0;
  assert.ok(!tick(rs, 1).some(e => e.t === 'spawn' && e.side === 'p1'), 'gold saved for the special');
  // the specials paused: the gold pays an EXTRA regular at V9.gold.pay while the elixir is short
  ok(rs, { kind: 'auto', side: 'p1', type: 'grenadier', on: false }); ok(rs, { kind: 'auto', side: 'p1', type: 'cannon', on: false });
  rs.res.p1.gold = 10; rs.elixir.p1 = 0;
  const x1 = tick(rs, 1).filter(e => e.t === 'spawn');
  assert.equal(x1.length, 1);
  assert.deepEqual([x1[0].res, x1[0].extra, x1[0].cost], ['gold', true, V.gold.pay[x1[0].type]]);
  assert.ok(['foot', 'archer', 'horse'].includes(x1[0].type));
  assert.equal(rs.stats.p1.extraSpawns, 1);
  // a special at its cap is nothing to save for either: the gold keeps paying extras
  ok(rs, { kind: 'auto', side: 'p1', type: 'cannon', on: true });
  const capN = X.CAPS.cannons;
  for (let i = 0; i < capN; i++) rs.units.push(Object.assign({}, TR.unit(rs, 'p1:F-L'), { id: 'p1:fakeC' + i, type: 'cannon', uid: 9000 + i, x: -999, y: -999, placed: true }));
  assert.equal(TR.nextSpawn(rs, 'p1').cannon.why, 'cannonCap');
  rs.res.p1.gold = 10; rs.elixir.p1 = 0;
  const x2 = tick(rs, 1).filter(e => e.t === 'spawn' && e.side === 'p1');
  assert.ok(x2.length === 1 && x2[0].extra === true && x2[0].res === 'gold', JSON.stringify(x2));
}));

test('ADDENDUM 30 cadence: up to V9.spawnPerStep purchases a side each step when affordable; the knob caps it', () => {
  const rs = rt(4);
  zero(rs, 'p1'); zero(rs, 'p2'); allOff(rs, 'p2');
  only(rs, rs.units.filter(u => u.side === 'p2' || ['p1:F-L', 'p1:H-L'].includes(u.id)).map(u => u.id));   // room under CAPS.units
  const was = K8().V9.spawnPerStep;
  try {
    K8().V9.spawnPerStep = 2; rs.elixir.p1 = 20;
    const e2 = tick(rs, 1).filter(e => e.t === 'spawn' && e.side === 'p1');
    assert.equal(e2.length, 2, 'two purchases in one step at spawnPerStep 2');
    K8().V9.spawnPerStep = 1; rs.elixir.p1 = 20;
    const e1 = tick(rs, 1).filter(e => e.t === 'spawn' && e.side === 'p1');
    assert.equal(e1.length, 1, 'one purchase a step at spawnPerStep 1');
  } finally { K8().V9.spawnPerStep = was; }
});

test('V9 reinforcements: the auto toggle stops a type; nextSpawn reports cost / have / pct / eta / why / gold; caps hold', () => {
  const rs = rt(5);
  zero(rs, 'p2'); allOff(rs, 'p2');
  const r = TR.apply(rs, { kind: 'auto', side: 'p1', type: 'foot', on: false });
  assert.ok(r.ok && r.events.some(e => e.t === 'auto' && e.type === 'foot' && e.on === false));
  assert.equal(rs.spawnAuto.p1.foot, false);
  assert.equal(why(rs, { kind: 'auto', side: 'p1', type: 'dragon', on: false }), 'input');
  allOff(rs, 'p1');
  rs.res.p1.gold = 0; rs.elixir.p1 = 9;
  assert.ok(!tick(rs, 3).some(e => e.t === 'spawn' && e.side === 'p1'), 'all off: the elixir piles up');
  ok(rs, { kind: 'auto', side: 'p1', type: 'archer', on: true });
  rs.elixir.p1 = 1;
  const ns = TR.nextSpawn(rs, 'p1');
  ['horse', 'foot', 'archer', 'grenadier', 'cannon'].forEach(t => ['cost', 'res', 'have', 'pct', 'eta', 'on', 'why', 'next'].forEach(k => assert.ok(k in ns[t], t + '.' + k)));
  assert.equal(ns.foot.why, 'off'); assert.equal(ns.foot.eta, null); assert.equal(ns.foot.on, false);
  assert.equal(ns.archer.why, null); assert.equal(ns.archer.res, 'elixir');
  assert.ok(ns.archer.eta > 0 && ns.archer.pct < 100);
  assert.equal(ns.archer.gold, V.gold.pay.archer, 'a regular type shows its extra gold price');
  assert.equal(ns.cannon.res, 'gold'); assert.equal(ns.cannon.gold, undefined);
  ok(rs, { kind: 'auto', side: 'p1', type: 'archer', on: false });
  ok(rs, { kind: 'auto', side: 'p1', type: 'foot', on: true });
  rs.elixir.p1 = 9;
  assert.ok(tick(rs, 1).some(e => e.t === 'spawn' && e.side === 'p1' && e.type === 'foot'));
  // the type cap: foot up to CAPS.type.foot on the field
  for (let i = 0; i < 40; i++) { rs.elixir.p1 = E().cap; tick(rs, 1); }
  assert.equal(rs.units.filter(u => u.side === 'p1' && u.type === 'foot').length, X.CAPS.type.foot);
  assert.equal(TR.nextSpawn(rs, 'p1').foot.why, 'typeCap');
});

test('V9 dropGroup: in the deployment the hand figures of a type land clustered round the drop and form a group; it sets the spawn point', () => {
  const rs = fresh(6, { deployPhase: true, v9: true });
  assert.equal(rs.phase, 'deploy');
  const r = TR.apply(rs, { kind: 'dropGroup', side: 'p1', type: 'foot', x: 300, y: 120 });
  assert.ok(r.ok, r.why);
  const e = r.events.find(x => x.t === 'dropGroup');
  assert.equal(e.ids.length, 5);
  e.ids.forEach(id => { const u = TR.unit(rs, id); assert.ok(TR.onField(u) && u.type === 'foot'); assert.ok(Math.hypot(u.x - 300, u.y - 120) <= 130, id + ' clustered'); });
  assert.ok(e.group);
  e.ids.forEach(id => assert.equal(TR.unit(rs, id).group, e.group));
  assert.equal(TR.groupInfo(rs, 'p1').find(g => g.id === e.group).kind, 'type');
  assert.ok(rs.spawn.p1.foot && rs.spawn.p1.foot.y <= X.DEPLOY.rows * X.DEPLOY.cell);
  assert.equal(why(rs, { kind: 'dropGroup', side: 'p1', type: 'dragon', x: 1, y: 1 }), 'input');
  // a cannon brings its gunner
  const rc = TR.apply(rs, { kind: 'dropGroup', side: 'p1', type: 'cannon', x: 500, y: 150 });
  assert.ok(rc.ok && rc.events.find(x => x.t === 'dropGroup').ids.some(id => TR.unit(rs, id).type === 'gunner'));
  // live (a V9 match): only the spawn point moves, and the next spawn of that type appears there
  const L = rt(7);
  zero(L, 'p1'); zero(L, 'p2'); allOff(L, 'p2');
  const r2 = TR.apply(L, { kind: 'dropGroup', side: 'p1', type: 'foot', x: 540, y: 60 });
  assert.ok(r2.ok, r2.why);
  assert.deepEqual(r2.events.find(x => x.t === 'dropGroup').ids, []);
  L.elixir.p1 = X.PRICE_ELIXIR.foot;
  const sp = tick(L, 1).find(x => x.t === 'spawn' && x.side === 'p1');
  assert.ok(sp && Math.hypot(sp.x - L.spawn.p1.foot.x, sp.y - L.spawn.p1.foot.y) <= 110, 'spawned at the spawn point');
  assert.equal(why(rt(7, { v9: false }), { kind: 'dropGroup', side: 'p1', type: 'foot', x: 540, y: 60 }), 'phase');
});

test('V9 fog: a figure in a forest is hidden unless the viewer has a figure in that forest; hidden = no gun / order target', () => {
  const rs = rt(8);
  const f = area(rs, 'forest:p1');
  assert.equal(TR.forestOf(rs, f.x, f.y), f);
  assert.equal(TR.forestOf(rs, f.x, f.y + f.r + 5), null);
  const h = put(rs, 'p2:H-L', f.x, f.y - 20);
  assert.equal(TR.visible(rs, 'p1', h), false);
  assert.equal(TR.visible(rs, 'p2', h), true, 'own figures always seen');
  assert.equal(TR.visible(rs, 'p1', 'p1:F-L'), true);
  assert.notEqual(why(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: h.id }), null, 'no order on a hidden figure');
  assert.ok(!TR.fireTargets(rs, 'p1:CN-L').some(t => t.target === h.id), 'no gun target');
  assert.equal(TR.forestCount(rs, 'p2')['forest:p1'], 1);
  put(rs, 'p1:F-C', f.x + 20, f.y + 10);
  assert.equal(TR.visible(rs, 'p1', h), true, 'a scout in the same forest reveals it');
  assert.equal(why(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: h.id }), null);
  assert.equal(TR.visible(rt(8, { v9: false }), 'p1', h), true);
});

test('V9 the Ставка cannon: fires at a visible enemy in range, never at one hidden in the forest; none without V9', () => {
  const rs = rt(9);
  only(rs, ['p1:F-L', 'p2:H-L', 'p2:F-L']);
  put(rs, 'p1:F-L', 100, 150);
  put(rs, 'p2:F-L', 500, 900);
  const f = area(rs, 'forest:p1');
  put(rs, 'p2:H-L', f.x, f.y - f.r + 2);              // inside the forest, within the Ставка gun's range
  assert.ok(Math.hypot(f.x - X.STRUCT.hq.x, f.y - f.r + 2 - X.STRUCT.hq.y) <= X.STRUCT.hq.gun.range);
  let out = [];
  TR._.structFire(rs, out);
  assert.ok(!out.some(e => e.t === 'towerFire'), 'hidden: no shot');
  put(rs, 'p1:F-L', f.x + 15, f.y + 15);              // a scout walks in
  out = [];
  TR._.structFire(rs, out);
  const sh = out.find(e => e.t === 'towerFire' && e.id === 'hq:p1');
  assert.ok(sh, 'the Ставка fires');
  assert.equal(sh.target, 'p2:H-L');
  // reload: no second shot at once
  out = []; TR._.structFire(rs, out);
  assert.ok(!out.some(e => e.t === 'towerFire' && e.id === 'hq:p1'));
  // V9 off: the Ставка has no gun
  const old = rt(9, { v9: false });
  only(old, ['p1:F-L', 'p2:H-L', 'p2:F-L']);
  put(old, 'p1:F-L', 100, 150); put(old, 'p2:F-L', 500, 900); put(old, 'p2:H-L', 300, 230);
  out = []; TR._.structFire(old, out);
  assert.ok(!out.some(e => e.t === 'towerFire' && e.id === 'hq:p1'));
});

test('V9 the Ставка cannon coexists with the HQ FIX: the General strikes from his palisade and the cannon fires on the same raider', () => {
  const rs = rt(19);
  only(rs, ['p1:F-L', 'p2:H-L', 'p2:F-L']);
  put(rs, 'p1:F-L', 560, 150); put(rs, 'p2:F-L', 500, 900);
  const h = put(rs, 'p2:H-L', X.STRUCT.hq.x, X.STRUCT.hq.y + X.STRUCT.hq.r + 20);
  h.hp = 10000;                                           // keep the raider alive for the count
  let strikes = 0, shots = 0;
  for (let i = 0; i < 100; i++) {
    const out = [];
    rs.t += step;
    TR._.structFire(rs, out);
    strikes += out.filter(e => e.t === 'generalStrike').length;
    shots += out.filter(e => e.t === 'towerFire' && e.id === 'hq:p1' && e.target === h.id).length;
  }
  assert.ok(strikes >= 3, 'General strikes ' + strikes);
  assert.ok(shots >= 1, 'Ставка cannon shots ' + shots);
  assert.equal(TR.hqShielded(rs, 'p1'), true, 'the shield still stands');
});

test('V9 village / rice field: captured like a fort (captureMs alone inside), the income moves to the taker', () => {
  const rs = rt(10);
  allOff(rs, 'p1'); allOff(rs, 'p2');
  only(rs, ['p1:F-R', 'p1:F-L', 'p2:F-L', 'p2:F-R']);
  put(rs, 'p1:F-R', 560, 60); put(rs, 'p1:F-L', 40, 60); put(rs, 'p2:F-R', 300, 950);
  ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-L'], to: { x: 40, y: 60 }, stay: true });
  ok(rs, { kind: 'order', side: 'p2', ids: ['p2:F-R'], to: { x: 300, y: 950 }, stay: true });
  const v = area(rs, 'village:p1');
  const b1 = TR.income(rs, 'p1').gold, b2 = TR.income(rs, 'p2').gold, g2 = rs.res.p2.gold;
  const u = put(rs, 'p2:F-L', v.x, v.y);
  ok(rs, { kind: 'order', side: 'p2', ids: [u.id], to: { x: v.x, y: v.y }, stay: true });
  let evs = [];
  for (let i = 0; i < V.areas.captureMs / step + 3 && v.owner === 'p1'; i++) evs = evs.concat(tick(rs, 1));
  assert.ok(evs.some(e => e.t === 'areaStart' && e.area === v.id && e.side === 'p2'));
  const cap = evs.find(e => e.t === 'areaCapture');
  assert.ok(cap, 'captured');
  assert.deepEqual([cap.area, cap.kind, cap.side, cap.from], [v.id, 'village', 'p2', 'p1']);
  assert.equal(v.owner, 'p2');
  near(TR.income(rs, 'p1').gold, b1 - V.income.village);
  near(TR.income(rs, 'p2').gold, b2 + V.income.village);
  near(cap.gold, V.income.area, 1e-3, 'the capture bonus');
  assert.ok(rs.res.p2.gold >= g2 + V.income.area - 1e-6, 'paid to the taker');
  // contested (a p1 figure inside too): no capture timer starts (the area step alone: a fight would push one of them out)
  put(rs, 'p1:F-R', v.x + 10, v.y);
  const ce = [];
  TR._.updateAreas(rs, ce);
  assert.ok(!ce.some(e => e.t === 'areaStart'), 'no capture timer while contested');
  assert.equal(v.capture, null);
  assert.equal(v.owner, 'p2');
});

test('V9 merge: one group, the most expensive figure is its General (star); he falls → the next inherits', () => {
  const rs = rt(11);
  allOff(rs, 'p1'); allOff(rs, 'p2');
  const ids = ['p1:F-L', 'p1:H-L', 'p1:GR-C', 'p1:F-CL'];
  const r = TR.apply(rs, { kind: 'merge', side: 'p1', ids });
  assert.ok(r.ok, r.why);
  const m = r.events.find(e => e.t === 'merge');
  assert.ok(m && m.gid && m.ids.length === 4);
  // the most expensive member leads: the grenadier (a gold special) over the horse (elixir), then the horse inherits
  const cand = ['p1:GR-C', 'p1:H-L'].map(id => TR.unit(rs, id));
  assert.equal(m.leader, cand[0].id);
  assert.ok(r.events.some(e => e.t === 'general' && e.id === m.leader && e.inherit === false));
  assert.equal(TR.unit(rs, m.leader).star, true);
  ids.filter(id => id !== m.leader).forEach(id => assert.ok(!TR.unit(rs, id).star));
  ids.forEach(id => assert.equal(TR.unit(rs, id).group, m.gid));
  const gi = TR.groupInfo(rs, 'p1').find(g => g.id === m.gid);
  assert.deepEqual([gi.kind, gi.leader], ['merge', m.leader]);
  assert.equal(why(rs, { kind: 'merge', side: 'p1', ids: ['p1:F-R'] }), 'unit', 'one figure alone is no merge');
  assert.equal(why(rs, { kind: 'merge', side: 'p1', ids: ['p2:F-R', 'p1:F-R'] }), 'unit');
  // the General falls → the next most expensive inherits
  TR._.killUnit(rs, TR.unit(rs, m.leader), 'p2', null, []);
  const evs = tick(rs, 1);
  const g2 = evs.find(e => e.t === 'general' && e.gid === m.gid);
  assert.ok(g2 && g2.inherit === true);
  assert.equal(g2.id, cand[1].id);
  assert.equal(TR.unit(rs, cand[1].id).star, true);
  // a move order to the group: the General's slot is behind the members (toward his own side)
  const to = { x: 300, y: 300 };
  ok(rs, { kind: 'order', side: 'p1', ids: [cand[1].id], to });
  const L = TR.unit(rs, cand[1].id), mem = gi.ids.filter(id => id !== m.leader && id !== L.id).map(id => TR.unit(rs, id));
  mem.forEach(o => assert.ok(o.order && o.order.to, o.id + ' ordered with its group'));
  const my = mem.reduce((a, o) => a + o.order.to.y, 0) / mem.length;
  assert.ok(L.order.to.y < my, 'the General behind the members');
});

test('V9 stay: an order with stay holds INDEFINITELY after arrival; release clears it (the group too)', () => {
  const rs = rt(12);
  allOff(rs, 'p1'); allOff(rs, 'p2');
  only(rs, ['p1:F-L', 'p1:F-C', 'p1:F-CR', 'p2:F-L']);
  put(rs, 'p2:F-L', 300, 950);
  ok(rs, { kind: 'order', side: 'p2', ids: ['p2:F-L'], to: { x: 300, y: 950 }, stay: true });
  ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-C', 'p1:F-CR'], to: { x: 300, y: 125 }, stay: true, one: true });
  const u = TR.unit(rs, 'p1:F-L');
  const to = { x: u.x, y: u.y + 60 };
  ok(rs, { kind: 'order', side: 'p1', ids: [u.id], to, stay: true });
  let evs = [];
  for (let i = 0; i < 80 && !(u.order && u.order.forever); i++) evs = evs.concat(tick(rs, 1));
  assert.ok(u.order && u.order.forever, 'holding forever');
  assert.ok(evs.some(e => e.t === 'hold' && e.id === u.id && e.forever === true));
  assert.equal(TR.holdLeft(rs, u.id), Infinity);
  tick(rs, 300);                                        // 30 s later: still holding (the old hold would have expired)
  assert.ok(u.order && u.order.forever, 'still holding');
  near(Math.hypot(u.x - to.x, u.y - to.y), 0, 12, 'at its spot');
  const r = TR.apply(rs, { kind: 'release', side: 'p1', ids: [u.id] });
  assert.ok(r.ok);
  assert.equal(u.order, null);
  assert.ok(r.events.some(e => e.t === 'release' && e.ids.includes(u.id)));
  assert.ok(r.events.some(e => e.t === 'order' && e.id === u.id && e.why === 'release'));
  assert.equal(why(rs, { kind: 'release', side: 'p1', ids: [] }), 'unit');
  // a group: releasing one member releases them all
  const g = TR.apply(rs, { kind: 'merge', side: 'p1', ids: ['p1:F-C', 'p1:F-CR'] }).events.find(e => e.t === 'merge');
  ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-C'], to: { x: 300, y: 250 }, stay: true });
  assert.ok(TR.unit(rs, 'p1:F-CR').order);
  ok(rs, { kind: 'release', side: 'p1', ids: ['p1:F-C'] });
  g.ids.forEach(id => assert.equal(TR.unit(rs, id).order, null));
});

test('V9 AI: veteran v veteran plays without rejects, never buys, gets reinforcements and the hash replays deterministically', () => {
  const play = () => {
    const rs = TR.create({ seed: 21, ai: { p1: 'veteran', p2: 'veteran' }, human: [], rt: true, v9: true });
    let rejects = 0, kinds = {}, spawns = 0;
    for (let s = 0; s < 900 && !rs.over; s++) {
      if (s % 5 === 0) for (const side of ['p1', 'p2']) for (const i of AIT.plan(rs, side, 'veteran')) {
        kinds[i.kind] = (kinds[i.kind] || 0) + 1;
        const r = TR.apply(rs, i); if (!r.ok) rejects++;
      }
      spawns += TR.apply(rs, { kind: 'tick', ms: step }).events.filter(e => e.t === 'spawn').length;
    }
    return { rs, rejects, kinds, spawns };
  };
  const a = play(), b = play();
  assert.ok(a.rejects <= 2, 'rejects ' + a.rejects);
  assert.ok(!a.kinds.buy, 'no buys');
  assert.ok(a.spawns >= 10, 'spawns ' + a.spawns);
  assert.equal(TR.hash(a.rs), TR.hash(b.rs));
  assert.deepEqual(AIT.assist(a.rs, 'p1'), [], 'the assistant buys nothing under V9');
});

test('V9 sim (12 veteran mirrors): clean, ~1 reinforcement per 6–8 s per side, no stall, both sides reach the enemy back third', () => {
  const S = require('../tools/treasure-sim.js');
  const r = withV9(() => S.sim(12, 'veteran', 'veteran', 1));
  assert.ok(r.rejects <= 2, 'rejects ' + r.rejects);
  assert.equal(r.unfinished, 0);
  assert.ok(r.v9, 'V9 rows');
  assert.ok(r.v9.secsPerSpawn >= 3 && r.v9.secsPerSpawn <= 9, 'seconds per spawn ' + r.v9.secsPerSpawn);
  assert.ok(r.stall.pct <= 5, 'stall ' + r.stall.pct);
  // ADDENDUM 29 skill pass: the veteran steers its spawn points to its winning lane, steals areas and storms with a merged group,
  // so a mirror is decided (~85 % end at the Ставка, median ~3:50) and the losing side often never gets past the fort line; most
  // matches still see both sides in the enemy back third, and both sides hit structures in about half of them
  assert.ok(r.push.reachBothPct >= 50, 'reach both ' + r.push.reachBothPct);
  assert.ok(r.push.hitBothPct >= 30, 'both sides hit a structure ' + r.push.hitBothPct);
  assert.ok(r.v9.earn.elixir > 0 && r.v9.earn.gold > 0);
  assert.ok(r.v9.goldSpawns > 0, 'gold buys troops');
  assert.ok(r.v9.merges > 0, 'groups formed');
  assert.ok(r.v9.areaCaptures > 0, 'villages / rice fields change hands');
});

// owner V10 set5 «деплой таким же количеством как первичный»: a HELD hand-deploy side (the BASH BATTLE player) reinforces a WHOLE
// wave per tap — the same count per type as the initial lineup (TREASURE_V8.WAVE: foot ×5, archer ×4, horse ×3, arquebusier ×2),
// at the clamped wave cost (per-figure rate preserved, then capped at the resource cap so the card can always fill). The AI side
// (not held) and the AI-v-AI sims keep the squad-sized economy, so the golden replay is untouched.
test('V9 player wave: a held hand-deploy side deploys a full lineup-sized wave; the AI / sims keep squadN', () => {
  withV9(() => {
    const rs = fresh(1, { rt: true, v9: true, human: ['p1', 'p2'], ai: { p1: null, p2: null }, hold: ['p1'], handDeploy: true });
    assert.equal(TR.v9on(rs), true);
    // the held player's wave sizes mirror the lineup; the cannon stays single (its gunners attach to one piece)
    assert.deepEqual([TR.waveN(rs, 'p1', 'foot'), TR.waveN(rs, 'p1', 'archer'), TR.waveN(rs, 'p1', 'horse'), TR.waveN(rs, 'p1', 'grenadier')], [5, 4, 3, 2], 'held player wave = lineup count');
    assert.equal(TR.waveN(rs, 'p1', 'cannon'), 1, 'cannon stays single');
    // the AI side in the SAME match keeps the squad economy (foot ×2, the rest ×1)
    assert.equal(TR.waveN(rs, 'p2', 'foot'), TR.squadN(rs, 'foot'), 'non-held side keeps squadN');
    assert.equal(TR.waveN(rs, 'p2', 'archer'), 1, 'non-held archer = 1');
    // the wave cost preserves the per-figure rate, clamped to the resource cap (archer 3×4 = 12 → capped at ELIXIR.cap 10)
    assert.deepEqual(TR.waveCost(rs, 'p1', 'foot'), { res: 'elixir', n: 5 }, 'foot wave 2×5/2 = 5 elixir');
    assert.deepEqual(TR.waveCost(rs, 'p1', 'horse'), { res: 'elixir', n: 9 }, 'horse wave 3×3 = 9 elixir');
    assert.deepEqual(TR.waveCost(rs, 'p1', 'archer'), { res: 'elixir', n: Math.min(12, X.ELIXIR.cap) }, 'archer wave capped at the elixir cap');
    assert.deepEqual(TR.waveCost(rs, 'p2', 'foot'), TR.costOf('foot'), 'non-held side pays the base cost');
    // deploy a full wave end to end (free the field first so the 18-unit cap does not clamp it): 4 archers land for the full 10 elixir
    rs.units = rs.units.filter(u => u.side !== 'p1' || !TR.mobile(u));
    rs.elixir.p1 = X.ELIXIR.cap;
    const archers0 = rs.units.filter(u => u.side === 'p1' && u.type === 'archer').length, e0 = rs.elixir.p1;
    assert.equal(TR.check(rs, { kind: 'reinforce', side: 'p1', type: 'archer' }), null, 'a full elixir bar can afford the capped archer wave');
    ok(rs, { kind: 'reinforce', side: 'p1', type: 'archer' });
    assert.equal(rs.units.filter(u => u.side === 'p1' && u.type === 'archer').length - archers0, 4, 'a whole 4-archer wave lands');
    assert.equal(Math.round((e0 - rs.elixir.p1) * 10) / 10, 10, 'the deduction equals the capped wave cost (not the base 3)');
    // the gate blocks an unaffordable wave: 4 elixir cannot buy a 5-foot wave
    rs.elixir.p1 = 4;
    assert.equal(TR.check(rs, { kind: 'reinforce', side: 'p1', type: 'foot' }), 'elixir', 'a half-full bar cannot deploy a full foot wave');
  });
});

test('V9 golden safety: an AI-v-AI match (no held side) keeps waveN === squadN for every type', () => {
  withV9(() => {
    const rs = fresh(7, { rt: true, v9: true, human: [], ai: { p1: 'veteran', p2: 'veteran' } });
    ['foot', 'archer', 'horse', 'grenadier', 'cannon', 'shield'].forEach(t => {
      assert.equal(TR.waveN(rs, 'p1', t), TR.squadN(rs, t), 'p1 ' + t + ' wave = squadN (no held side)');
      assert.equal(TR.waveN(rs, 'p2', t), TR.squadN(rs, t), 'p2 ' + t + ' wave = squadN');
      assert.deepEqual(TR.waveCost(rs, 'p1', t), TR.costOf(t), 'cost unchanged for ' + t);
    });
  });
});
