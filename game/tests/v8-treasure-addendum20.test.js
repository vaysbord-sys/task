'use strict';
/* V8 «Сокровища» / Treasure — OWNER-FIX-2 ADDENDUM 20 (js/treasure.js, js/data.js TREASURE_V8, js/ai-treasure.js,
   tools/treasure-sim.js): forts block cannonballs (FORTS: 15 HP castle / 10 HP small fort, rubble at 0, shelter halves a ball),
   the owner's accuracy curve CANNON.CURVE (≈50 % near the gun, 80 % just past the forts, ≈30 %, 15–20 % mid enemy half) times the
   release quality q (AIM; always < 100 %), the 100-point HP model with DAMAGE % per weapon (a ball takes ½ foot, ⅓ horse, ½ archer,
   ¼ General, ¼ grenadier), the grenadier (heavy infantry: rider power, slower than foot, tougher, a bit pricier, START.grenadier in
   the lineup / deploy hand, shop, art, RU names), and the sim's --params override, `log` and `fun`. */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const { BC, TR, AIT, X, fresh, only, put, ok, why, firstSeed } = require('./v8-treasure-helpers.js');

const SIM = path.join(__dirname, '..', 'tools', 'treasure-sim.js');

// ---------------------------------------------------------------- params
test('ADDENDUM 20 knobs: every number is a named TREASURE_V8 param', () => {
  assert.deepEqual(X.HP, { foot: 100, archer: 100, rider: 100, grenadier: 100, gunner: 100, cannon: 100, camp: 100, cart: 100, shield: 220, mortar: 70, skirmisher: 60 });
  ['melee', 'cannon', 'archer'].forEach(w => ['foot', 'archer', 'gunner', 'horse', 'grenadier', 'cannon', 'general', 'cart'].forEach(t =>
    assert.equal(typeof X.DAMAGE[w][t], 'number', 'DAMAGE.' + w + '.' + t)));
  assert.ok(Array.isArray(X.CANNON.CURVE) && X.CANNON.CURVE.length >= 4);
  assert.ok(Array.isArray(X.ARCHER.CURVE) && X.ARCHER.CURVE.length >= 2);
  assert.equal(X.CANNON.max, undefined, 'the old linear knobs are gone'); assert.equal(X.CANNON.k, undefined);
  assert.equal(typeof X.AIM.q, 'number'); assert.equal(X.AIM.mul.length, 2); assert.equal(X.AIM.add.length, 2);
  assert.deepEqual(X.FORTS.hp, { big: 11, small: 5 });
  assert.equal(typeof X.FORTS.shelter, 'number'); assert.equal(X.FORTS.block, true);
  ['rookie', 'veteran', 'warlord'].forEach(l => { const a = X.AI.aim[l]; assert.ok(a[0] >= 0 && a[1] <= 1 && a[0] <= a[1], 'AI.aim.' + l); });
  assert.ok(X.AI.aim.rookie[1] <= X.AI.aim.warlord[1] && X.AI.aim.rookie[0] <= X.AI.aim.veteran[0] && X.AI.aim.veteran[0] <= X.AI.aim.warlord[0], 'better levels release better');
  assert.equal(X.START.grenadier, 2);   // owner V10 set6: two arquebusiers a side at the start
});

// ---------------------------------------------------------------- HP model
test('HP model: a cannonball takes ½ of a footman, ⅓ of a horse, ½ of an archer, ¼ of the General, ¼ of a grenadier — never a kill from full', () => {
  const frac = (w, t) => TR.dmgPts(w, t) / TR.hpMax(t);
  assert.equal(frac('cannon', 'foot'), 0.5);
  assert.ok(Math.abs(frac('cannon', 'horse') - 1 / 3) < 0.01);
  assert.equal(frac('cannon', 'archer'), 0.5);
  assert.equal(frac('cannon', 'general'), 0.25);
  assert.equal(frac('cannon', 'grenadier'), 0.25);
  ['foot', 'horse', 'archer', 'general', 'grenadier', 'gunner', 'cannon'].forEach(t => assert.ok(TR.dmgPts('cannon', t) < TR.hpMax(t), t + ' survives one ball'));
  // the same 100-point scale for melee and arrows (real-time pass: fights every 2.5 s, so smaller hits): foot 2, rider / grenadier 3,
  // General 2 (turn mode; real time uses FIGHT.general)
  assert.equal(TR.hitsToKill('melee', 'foot'), 1);   // design21 V2 + V1's lethal melee row (DAMAGE.melee foot 100)
  assert.equal(TR.hitsToKill('melee', 'horse'), 3);
  assert.equal(TR.hitsToKill('melee', 'grenadier'), 3);
  assert.equal(TR.hitsToKill('melee', 'general'), 2);
  assert.equal(TR.hitsToKill('cannon', 'foot'), 2);
  assert.equal(TR.hitsToKill('cannon', 'horse'), 3);
  assert.equal(TR.hitsToKill('cannon', 'general'), 4);
  // ADDENDUM 27 B (owner): arrows every 3.5 s, each weaker than before (was 20 % → 5 hits; now 16 % → 7)
  assert.equal(TR.hitsToKill('archer', 'foot'), Math.ceil(100 / X.DAMAGE.archer.foot));
  assert.ok(TR.hitsToKill('archer', 'foot') > TR.hitsToKill('cannon', 'foot'), 'an arrow hurts less than a ball');
  assert.equal(TR.hpMax('horse'), X.HP.rider); assert.equal(TR.hpMax('general'), X.HP.camp);
  // the General (Camp) starts on the same scale
  assert.equal(fresh(1).camps.p1.hp, 100);
});

test('HP model: a footman hit by two balls falls; the damage event carries dmg / hp / hpMax', () => {
  const shoot = hp => firstSeed(1, 150, s => {
    const rs = fresh(s);
    only(rs, ['p1:CN-L', 'p1:G-L', 'p1:F-L', 'p2:F-R', 'p2:H-L']);
    put(rs, 'p1:CN-L', 180, 125); put(rs, 'p2:F-R', 180, 400); TR.unit(rs, 'p2:F-R').hp = hp;
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-R' });
    return ev.find(e => e.t === 'fire').hit ? { rs, ev } : null;
  });
  const a = shoot(100), d = a.ev.find(e => e.t === 'damage');
  assert.equal(d.dmg, 50); assert.equal(d.hp, 50); assert.equal(d.hpMax, 100); assert.equal(d.killed, false);
  assert.equal(TR.unit(a.rs, 'p2:F-R').hp, 50); assert.equal(TR.wounded(a.rs, 'p2:F-R'), true);
  const b = shoot(50);
  assert.equal(TR.unit(b.rs, 'p2:F-R'), null);
  assert.ok(b.ev.some(e => e.t === 'damage' && e.killed));
  assert.equal(b.rs.stats.p1.hpCannon, 50);
});

test('HP model: melee converts hits to HP — a rider survives one hit (DAMAGE.melee.horse % of its HP)', () => {
  const v = firstSeed(1, 200, s => {
    const rs = fresh(s); rs.manual = false;
    only(rs, ['p1:F-L', 'p1:F-R', 'p2:H-L', 'p2:F-L']);
    put(rs, 'p1:F-L', 300, 460); put(rs, 'p2:H-L', 300, 500); put(rs, 'p1:F-R', 590, 30); put(rs, 'p2:F-L', 590, 990);
    const ev = ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:H-L' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    return f && f.winner === 'att' && f.hitsDef === 1 ? { rs, ev } : null;
  });
  assert.ok(v);
  const c = v.ev.find(e => e.t === 'casualty' && e.id === 'p2:H-L');
  const dm = TR.dmgPts('melee', 'horse');
  assert.equal(c.dmg, dm); assert.equal(c.hp, 100 - dm); assert.equal(c.hpMax, 100); assert.equal(c.killed, false);
});

// ---------------------------------------------------------------- accuracy
test('accuracy: the piecewise-linear curve; q scales it (AIM.mul / AIM.add), q = AIM.q is the plain curve; always below 100 %', () => {
  const C = X.CANNON.CURVE;
  assert.equal(TR.curveAt(C, -5), C[0][1], 'flat before the first point');
  assert.equal(TR.curveAt(C, 99999), C[C.length - 1][1], 'flat after the last point');
  assert.equal(TR.curveAt([[0, 10], [100, 30]], 50), 20);
  const mid = TR.accuracy('cannon', 440, X.AIM.q);
  assert.equal(mid.curve, 80);
  assert.equal(Math.round(mid.p0), 80, 'the default release reproduces the owner curve');
  const lo = TR.accuracy('cannon', 440, 0), hi = TR.accuracy('cannon', 440, 1);
  assert.equal(lo.p0, 80 * X.AIM.mul[0] + X.AIM.add[0]);
  assert.equal(hi.p0, 80 * X.AIM.mul[1] + X.AIM.add[1]);
  assert.ok(hi.p0 > mid.p0 && mid.p0 > lo.p0, 'a better release hits more');
  // shotOdds clamps to the cap (< 100): a perfect release at the sweet spot is still not certain
  const rs = fresh(3);
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR']); put(rs, 'p1:CN-L', 180, 50); put(rs, 'p2:F-CR', 180, 490);
  const best = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR', 1);
  assert.equal(best.p, Math.min(X.CANNON.cap, 99)); assert.ok(best.p < 100);
  assert.equal(best.q, 1);
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR', 0).p, Math.round(lo.p0));
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').q, X.AIM.q, 'no q → AIM.q');
  // the archer has its own (shorter, weaker) curve
  assert.equal(TR.accuracy('archer', 0, X.AIM.q).curve, X.ARCHER.CURVE[0][1]);
  assert.ok(TR.accuracy('archer', 300, 0.5).curve < TR.accuracy('archer', 100, 0.5).curve, 'arrows: closer is surer');
});

test('fire takes an optional q in [0, 1]: it is used for the roll and recorded in the event; out of range → input', () => {
  const rs = fresh(4);
  put(rs, 'p2:F-CR', 80, 400);
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR', q: 1.5 }), 'input');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR', q: -0.1 }), 'input');
  const odds = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR', 0.9).p;
  const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR', q: 0.9 });
  const f = ev.find(e => e.t === 'fire');
  assert.equal(f.q, 0.9);
  assert.equal(f.p, odds, 'the roll uses the odds at q 0.9');
  assert.equal(rs.log[rs.log.length - 1].q, 0.9, 'q is logged');
  // replayable: an untouched start, a shot with q, replayed from the log
  const r0 = fresh(4), t0 = TR.fireTargets(r0, 'p1:CN-L')[0].target;
  ok(r0, { kind: 'fire', cannon: 'p1:CN-L', target: t0, q: 0.2 });
  assert.equal(TR.hash(TR.replay(r0.cfg, r0.log)), TR.hash(r0));
});

test('the AI draws its release quality q per level from AI.aim (deterministic from the AI seed)', () => {
  const qs = { rookie: [], warlord: [] };
  for (let s = 1; s <= 40; s++) for (const lv of ['rookie', 'warlord']) {
    const rs = fresh(s); put(rs, 'p2:F-CR', 80, 400); put(rs, 'p2:F-L', 520, 400);
    AIT.plan(rs, 'p1', lv).filter(i => i.kind === 'fire').forEach(i => { assert.equal(typeof i.q, 'number'); qs[lv].push(i.q); });
  }
  assert.ok(qs.warlord.length > 0 && qs.rookie.length > 0);
  qs.rookie.forEach(q => assert.ok(q >= X.AI.aim.rookie[0] && q <= X.AI.aim.rookie[1]));
  qs.warlord.forEach(q => assert.ok(q >= X.AI.aim.warlord[0] && q <= X.AI.aim.warlord[1]));
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(avg(qs.warlord) > avg(qs.rookie), 'the warlord releases better on average');
  const rs = fresh(9); put(rs, 'p2:F-CR', 80, 400);
  assert.deepEqual(AIT.plan(rs, 'p1', 'veteran'), AIT.plan(TR.clone(rs), 'p1', 'veteran'), 'same state → same plan');
});

// ---------------------------------------------------------------- forts
test('forts block cannonballs: the first standing fort on the line takes the ball (always), nothing beyond it is hit', () => {
  const rs = fresh(5);
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR', 'p2:H-L']);
  put(rs, 'p1:CN-L', 300, 300); put(rs, 'p2:F-CR', 300, 700); // straight through the castle (300, 500)
  const so = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR');
  assert.equal(so.blocked, 'big'); assert.equal(so.p, 0);
  assert.equal(TR.shotBlocker(rs, 'p1:CN-L', 'p2:F-CR').id, 'big');
  assert.equal(TR.blocker(rs, { x: 300, y: 300 }, { x: 300, y: 700 }).id, 'big');
  assert.equal(TR.blocker(rs, { x: 180, y: 300 }, { x: 180, y: 700 }), null, 'x 180 passes between the west fort and the castle');
  const t = TR.fireTargets(rs, 'p1:CN-L').find(x => x.target === 'p2:F-CR');
  assert.equal(t.blocked, 'big');
  const big = TR.island(rs, 'big'), hp0 = big.hp;
  assert.equal(hp0, X.FORTS.hp.big);
  const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' });
  const f = ev.find(e => e.t === 'fire');
  assert.equal(f.blocked, 'big'); assert.equal(f.hit, false);
  const fh = ev.find(e => e.t === 'fortHit');
  assert.ok(fh); assert.equal(fh.island, 'big'); assert.equal(fh.hp, hp0 - 1); assert.equal(fh.hpMax, X.FORTS.hp.big); assert.equal(fh.blocked, true);
  assert.equal(TR.unit(rs, 'p2:F-CR').hp, 100, 'the target behind the fort is untouched');
  assert.equal(rs.stats.p1.blocked, 1); assert.equal(rs.stats.p1.fortHits, 1);
  // arrows fly over walls
  const r2 = fresh(5); only(r2, ['p1:A-L', 'p2:F-CR', 'p2:H-L']); put(r2, 'p1:A-L', 300, 380); put(r2, 'p2:F-CR', 300, 640);
  assert.equal(TR.shotOdds(r2, 'p1:A-L', 'p2:F-CR').blocked, null);
  // FORTS.block = false turns blocking off
  X.FORTS.block = false;
  try { assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').blocked, null); } finally { X.FORTS.block = true; }
});

test('forts: the gun\'s own fort and the target\'s fort never block; FORTS.blockOwn = false lets own forts pass', () => {
  const rs = fresh(6);
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR', 'p2:H-L']);
  const big = TR.island(rs, 'big');
  big.owner = 'p2'; put(rs, 'p2:F-CR', 300, 520); put(rs, 'p1:CN-L', 300, 200);
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').blocked, null, 'a unit inside the fort is shot at (cover), not blocked by it');
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').sheltered, true);
  // a fort the shooter owns blocks too by default
  put(rs, 'p2:F-CR', 300, 750); big.owner = 'p1';
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').blocked, 'big');
  X.FORTS.blockOwn = false;
  try { assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').blocked, null); } finally { X.FORTS.blockOwn = true; }
});

test('forts: HP 11 castle / 5 small (owner V10: halved so they fall twice as fast); at 0 the fort becomes rubble (fortDestroyed) — no blocking, no terrain bonus, enterable by anyone', () => {
  const rs = fresh(7);
  rs.islands.forEach(i => assert.equal(i.hp, i.id === 'big' ? 11 : 5));
  rs.islands.forEach(i => { assert.equal(i.hpMax, i.hp); assert.equal(i.rubble, false); });
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR', 'p2:H-L']);
  const w = TR.island(rs, 'w');
  w.hp = 1; w.owner = 'p2';
  put(rs, 'p1:CN-L', 90, 300); put(rs, 'p2:F-CR', 90, 700);
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').blocked, 'w');
  const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' });
  const fd = ev.find(e => e.t === 'fortDestroyed');
  assert.ok(fd); assert.equal(fd.island, 'w'); assert.equal(fd.side, 'p1'); assert.equal(fd.owner, 'p2');
  assert.equal(w.rubble, true); assert.equal(w.hp, 0); assert.equal(w.bonus, 0);
  assert.equal(rs.stats.p1.fortsDestroyed, 1);
  assert.equal(TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR').blocked, null, 'rubble blocks nothing');
  assert.ok(!TR.fireTargets(rs, 'p1:CN-L').some(t => t.target === 'fort:w'), 'rubble is no fire target');
  assert.ok(TR.EVENTS.indexOf('fortHit') >= 0 && TR.EVENTS.indexOf('fortDestroyed') >= 0);
  // a unit standing in the rubble is in the open: no cover, no shelter
  put(rs, 'p2:F-CR', w.x, w.y);
  const so = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR');
  assert.equal(so.cover, false); assert.equal(so.sheltered, false);
  // the hash covers fort HP and rubble (replays stay exact)
  const a = fresh(7), b = fresh(7); TR.island(b, 'e').hp = 4;
  assert.notEqual(TR.hash(a), TR.hash(b));
});

test('forts: a cannon may target a standing fort it does not own (FORTS.targetBonus), never its own', () => {
  const rs = fresh(8);
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR', 'p2:H-L']);
  put(rs, 'p1:CN-L', 90, 200);
  const so = TR.shotOdds(rs, 'p1:CN-L', 'fort:w');
  assert.equal(so.mods, X.FORTS.targetBonus);
  assert.ok(TR.fireTargets(rs, 'p1:CN-L').some(t => t.target === 'fort:w'));
  TR.island(rs, 'w').owner = 'p1';
  assert.ok(!TR.fireTargets(rs, 'p1:CN-L').some(t => t.target === 'fort:w'), 'not an own fort');
  TR.island(rs, 'w').owner = 'npc';
  const v = firstSeed(1, 60, s => {
    const r = fresh(s); only(r, ['p1:CN-L', 'p1:G-L', 'p2:F-CR', 'p2:H-L']); put(r, 'p1:CN-L', 90, 200);
    const ev = ok(r, { kind: 'fire', cannon: 'p1:CN-L', target: 'fort:w' });
    return ev.find(e => e.t === 'fire').hit ? { r, ev } : null;
  });
  assert.equal(TR.island(v.r, 'w').hp, X.FORTS.hp.small - 1);
  assert.equal(v.ev.find(e => e.t === 'fortHit').blocked, false);
});

test('shelter: a unit inside a standing fort takes FORTS.shelter % of a cannonball', () => {
  const v = firstSeed(1, 150, s => {
    const rs = fresh(s);
    only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR', 'p2:H-L']);
    const w = TR.island(rs, 'w'); w.owner = 'p2';
    put(rs, 'p1:CN-L', 90, 200); put(rs, 'p2:F-CR', w.x, w.y);
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' });
    return ev.find(e => e.t === 'fire').hit ? { rs, ev } : null;
  });
  assert.ok(v);
  const d = v.ev.find(e => e.t === 'damage');
  assert.equal(d.dmg, Math.round(TR.dmgPts('cannon', 'foot') * X.FORTS.shelter / 100));
  assert.equal(d.sheltered, true);
  assert.equal(TR.unit(v.rs, 'p2:F-CR').hp, 100 - d.dmg);
});

// ---------------------------------------------------------------- grenadier
test('grenadier: engine stats — rider power everywhere, slower than foot, tougher, a bit pricier, no cavalry edge against it', () => {
  assert.ok(TR.TYPES.indexOf('grenadier') >= 0);
  assert.ok(X.MOVE.grenadier < X.MOVE.foot, 'slower than foot');
  assert.ok(X.POWER.grenadier > X.POWER.foot && X.POWER.grenadier <= X.POWER.rider, 'design21 V2: heavier than foot, up to a rider (1.5)');
  assert.ok(TR.hitsToKill('melee', 'grenadier') > TR.hitsToKill('melee', 'foot'), 'more HP in melee');
  assert.ok(TR.dmgPts('cannon', 'grenadier') < TR.dmgPts('cannon', 'foot'), 'tougher against cannon');
  assert.ok(X.PRICE.grenadier > X.PRICE.foot && X.PRICE.grenadier <= X.PRICE.foot + 2, 'a bit pricier than foot');
  assert.ok(X.PRICE_ELIXIR.grenadier >= X.PRICE.grenadier);   // ADDENDUM 23b: the same number in either currency
  const rs = fresh(10); rs.manual = false;
  const g = TR.unitsOf(rs, 'p1').find(u => u.type === 'grenadier');
  assert.ok(g);
  assert.equal(TR.power(g, true), X.POWER.grenadier); assert.equal(TR.power(g, false), X.POWER.grenadier, 'no drop at a gate');
  only(rs, ['p2:H-L', g.id, 'p1:F-L', 'p2:F-L']);
  put(rs, g.id, 300, 500); put(rs, 'p2:H-L', 300, 460);
  rs.side = 'p2';
  assert.equal(TR.preview(rs, 'p2:H-L', g.id).riderBonus, X.RIDER_VS_GRENADIER, 'heavy infantry stands up to cavalry');
});

test('grenadier: the shop sells it (gold and elixir), it arrives fresh at home with 100 HP, its own art and a G id', () => {
  const rs = fresh(11);
  // owner V10 set6: START.grenadier is 2, so clear p1's arquebusiers first to leave room under CAPS.type.grenadier for the two buys
  rs.units = rs.units.filter(u => ['p1:F-L', 'p1:F-R'].indexOf(u.id) < 0 && !(u.side === 'p1' && u.type === 'grenadier'));
  rs.purse.p1 = 20; rs.elixir.p1 = 10;
  const row = TR.shop(rs, 'p1').find(r => r.unit === 'grenadier');
  assert.ok(row); assert.equal(row.price, X.PRICE.grenadier); assert.equal(row.priceElixir, X.PRICE_ELIXIR.grenadier); assert.equal(row.why, null);
  const ev = ok(rs, { kind: 'buy', unit: 'grenadier' });
  const b = ev.find(e => e.t === 'buy');
  assert.equal(b.cost, X.PRICE.grenadier);
  const u = TR.unit(rs, b.id);
  assert.equal(u.type, 'grenadier'); assert.equal(u.hp, 100); assert.equal(TR.fresh(rs, u), true);
  assert.ok(X.ART.jp.grenadier.indexOf(u.art) >= 0, 'grenadier art from the culture list: ' + u.art);
  assert.equal(rs.stats.p1.buys.grenadier, 1);
  const e2 = ok(rs, { kind: 'buy', unit: 'grenadier', pay: 'elixir' }).find(e => e.t === 'buy');
  assert.equal(e2.cost, X.PRICE_ELIXIR.grenadier);
  // every culture maps a grenadier art that is not one of its foot faces
  ['jp', 'in', 'cn'].forEach(c => { const A = X.ART[c] || X.ART[Object.keys(X.ART).find(k => k.indexOf(c) === 0)]; if (!A) return;
    assert.ok(A.grenadier && A.grenadier.length, c + ' has grenadier art');
    A.grenadier.forEach(a => assert.ok((A.foot || []).indexOf(a) < 0, c + ': ' + a + ' is not a foot face')); });
});

test('grenadier: START.grenadier sets the lineup and the deploy hand (row 3); 0 removes them', () => {
  const rs = TR.create({ seed: 12, deployPhase: true, ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  assert.equal(TR.hand(rs, 'p1').grenadier, X.START.grenadier);
  const lineup = BC.data.treasureLineup('p1').filter(r => r.type === 'grenadier');
  assert.equal(lineup.length, X.START.grenadier);
  lineup.forEach(r => assert.equal(r.y, 125, 'row 3'));
  const keep = X.START.grenadier;
  X.START.grenadier = 0;
  try {
    const r0 = fresh(12);
    assert.equal(TR.unitsOf(r0, 'p1').filter(u => u.type === 'grenadier').length, 0);
    X.START.grenadier = 4;
    const r4 = fresh(12);
    assert.equal(TR.unitsOf(r4, 'p2').filter(u => u.type === 'grenadier').length, 4);
  } finally { X.START.grenadier = keep; }
});

test('grenadier: i18n names — V10 set5 renamed to RU «Аркебузир» / «Аркебузиры» (no Latin letters), EN Arquebusier(s)', () => {
  const I = require('../js/i18n.js');
  const dict = (I.i18n || I).DICT || (I.i18n || I).dict;
  const t = (lang, k) => {
    if (dict && dict[lang]) return dict[lang][k];
    const f = (I.i18n || I).t; return f ? f(k, null, lang) : undefined;
  };
  const ru1 = t('ru', 'tr.unit.grenadier'), ru2 = t('ru', 'tr.type.grenadier');
  if (ru1 === undefined) { // fall back to the raw table rows
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'i18n.js'), 'utf8');
    assert.ok(src.indexOf("['tr.unit.grenadier', 'Arquebusier', 'Аркебузир']") >= 0);
    assert.ok(src.indexOf("['tr.type.grenadier', 'Arquebusiers', 'Аркебузиры']") >= 0);
    return;
  }
  assert.equal(ru1, 'Аркебузир'); assert.equal(ru2, 'Аркебузиры');
  assert.ok(!/[A-Za-z]/.test(ru1 + ru2 + t('ru', 'tr.info.grenadier')), 'no Latin letters in RU');
  assert.equal(t('en', 'tr.unit.grenadier'), 'Arquebusier');
});

test('grenadier: the AI buys and fields them; a grenadier-only buyer plays cleanly', () => {
  const rs = fresh(13);
  rs.units = rs.units.filter(u => u.type !== 'grenadier' || u.side !== 'p1');
  rs.purse.p1 = 6;
  const plan = AIT.plan(rs, 'p1', 'veteran');
  assert.ok(plan.some(i => i.kind === 'buy' && i.unit === 'grenadier'), 'the veteran restocks grenadiers when out-muscled');
  const S = require('../tools/treasure-sim.js');
  const r = S.play(31, 'grenOnly', 'veteran');
  assert.equal(r.rejects, 0); assert.ok(r.rs.over);
  assert.ok(r.rs.stats.p1.buys.foot === 0 && r.rs.stats.p1.buys.horse === 0, 'only grenadiers bought');
});

// ---------------------------------------------------------------- sim tooling
test('sim: merge() deep-merges objects and replaces arrays / numbers', () => {
  const S = require('../tools/treasure-sim.js');
  const a = { A: { x: 1, y: { z: 2 } }, L: [1, 2, 3], n: 4 };
  S.merge(a, { A: { y: { w: 5 } }, L: [9], n: 7 });
  assert.deepEqual(a, { A: { x: 1, y: { z: 2, w: 5 } }, L: [9], n: 7 });
});

test('sim CLI: `log <seed> --params file` applies the override and prints a play-by-play with shots, fights and a result', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-params-'));
  const pf = path.join(dir, 'p.json');
  fs.writeFileSync(pf, JSON.stringify({ CANNON: { CURVE: [[0, 33], [760, 33]] }, AI: { BRAIN: { grenKeep: 0 } } }));
  const r = spawnSync(process.execPath, [SIM, 'log', '3', '--params', pf], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr);
  const out = r.stdout;
  assert.ok(/=== seed 3 /.test(out));
  assert.ok(/FIRE /.test(out), 'shots are listed');
  assert.ok(/curve 33%/.test(out), 'the override curve is in force');
  const guns = out.split('\n').filter(l => /FIRE\s+p\d:CN/.test(l));
  assert.ok(guns.length > 0 && guns.every(l => /curve 33%/.test(l)), 'every cannon shot uses the override curve');
  assert.ok(/FIGHT /.test(out)); assert.ok(/= score p1 /.test(out)); assert.ok(/=== result: /.test(out));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('sim: the fun report has every FUN / COMPETITIVE target row and the owner-pattern checks (tiny n, in-process)', async () => {
  const S = require('../tools/treasure-sim.js');
  const r = await S.fun(2, 1, { perSeat: 1, templates: false });   // fast mode: a loaded host must still finish the suite
  const names = r.rows.map(x => x.metric).join(' | ');
  ['melee fights per match', 'cannon share', 'archer share', 'a tower / the Ставка falls', 'overtime reached', 'blowouts',   // ADDENDUM 27 B: no wipe-outs 'General falls', 'fells him first wins', 'lead change',
    'P1 share of decisive, default', 'P1 share of decisive, both deploy', 'warlord v rookie', 'veteran v rookie', 'warlord v veteran',
    'every deploy template', 'foot-only', 'grenadier-only', 'spam', 'grenadiers bought', 'fort destroyed', 'rejected'].forEach(k =>
    assert.ok(names.indexOf(k) >= 0, 'row ' + k));
  r.rows.forEach(x => assert.equal(typeof x.pass, 'boolean'));
  assert.ok(r.owner.length >= 10);
  assert.ok(r.owner.every(x => x.pass), 'the default knobs keep the owner patterns: ' + JSON.stringify(r.owner.filter(x => !x.pass)));
  assert.ok(r.timing.games > 0 && r.timing.seconds >= 0);
});
