'use strict';
/* V8 BASH BATTLE Treasure — design21 PHASE 2 = V2 «Пика и картечь» (JUDGE §3 V2): the V2 knobs, canister splash, RIDER_VS_SHOOTER,
   the grenadier gate rule, the squad-aware AI buys and the storm charge reaching the enemy Camp. (The lineup is in
   v8-treasure-engine, the squad card in v8-treasure-economy, SPEAR.holdBonus in v8-treasure-combat.) */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, AIT, X, fresh, only, put, ok, why } = require('./v8-treasure-helpers.js');

const rt = (seed, extra) => fresh(seed == null ? 1 : seed, Object.assign({ rt: true }, extra || {}));
const parts = (rs, attId, target) => {
  const att = TR.unit(rs, attId), T = TR._.parseTarget(rs, target), g = TR._.greedyMarks(rs, null);
  return { att, P: TR._.participants(rs, att, T, g.acted, g.helped) };
};

test('V2 knobs: the judge\'s numbers are named TREASURE_V8 params', () => {
  assert.deepEqual(X.CAPS.type, { foot: 8, archer: 6, horse: 5, grenadier: 3, shield: 4, skirmisher: 5, mortar: 2 });   // ADDENDUM 30: + new types; archer 5→6 (owner V10 set6: 4-archer start)
  assert.equal(X.CAPS.units, 18); assert.equal(X.CAPS.cannons, 3);
  assert.equal(X.JOIN_CAP, 6); assert.equal(X.RIDER_VS_SHOOTER, 3);
  assert.deepEqual(X.SPEAR, { cancelsRiderEdge: true, holdBonus: 2 });
  // ADDENDUM 30 lobbed melee burst + owner V10 set6 arquebusier weapon knob (medium range, shorter than the archer's 360, slower reload)
  assert.deepEqual(X.GRENADIER, { ignoresFortTerrain: true, splash: { r: 60, pct: 45, edge: 0.4 },
                                  range: 240, CURVE: [[0, 72], [90, 62], [160, 46], [240, 30]], min: 4, cap: 72, reload: 1, reloadMs: 5500 });
  assert.ok(X.GRENADIER.range < X.ARCHER.range, 'the arquebusier out-ranges nobody: shorter reach than an archer');
  assert.deepEqual(X.CANNON.splash, { r: 90, pct: 70, edge: 0.4 });   // ADDENDUM 30 anti-blob: r 40→90, pct 50→70, with falloff
  assert.deepEqual([X.ELIXIR.start, X.ELIXIR.perSec, X.ELIXIR.cap], [3, 0.5, 10]);
  assert.deepEqual(X.SCORE.fort, { small: 5, big: 8 });
  assert.equal(X.AI.BRAIN.assaultValue, 1.05);
  assert.ok(X.FIGHT.general >= 34, 'a push that reaches the General can fell him');
  assert.ok(TR.WHYS.includes('typeCap') && TR.EVENTS.includes('splash'));
});

test('canister splash: every other enemy within CANNON.splash.r of a unit hit takes pct % of the ball; one splash event', () => {
  let hit = null;
  for (let s = 1; s < 80 && !hit; s++) {
    const rs = rt(s);
    only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-L', 'p2:F-CL', 'p2:F-R', 'p1:F-R']);
    put(rs, 'p1:CN-L', 300, 650); put(rs, 'p1:G-L', 300, 600);      // past the castle: a clear line
    put(rs, 'p2:F-L', 300, 800); put(rs, 'p2:F-CL', 330, 810); put(rs, 'p2:F-R', 420, 800); put(rs, 'p1:F-R', 270, 815);
    const r = TR.apply(rs, { kind: 'fire', side: 'p1', cannon: 'p1:CN-L', target: 'p2:F-L', q: 1 });
    assert.ok(r.ok, r.why);
    if (r.events.some(e => e.t === 'fire' && e.hit)) hit = { rs, evs: r.events };
  }
  assert.ok(hit, 'a hit within 80 seeds');
  const sp = hit.evs.find(e => e.t === 'splash');
  assert.ok(sp, 'a splash event');
  assert.deepEqual(sp.ids, ['p2:F-CL'], 'the neighbour within r only (not the far one, never an own figure, not the target)');
  assert.equal(sp.r, X.CANNON.splash.r); assert.equal(sp.cannon, 'p1:CN-L');
  const main = hit.evs.find(e => e.t === 'damage' && e.target === 'p2:F-L');
  const d = hit.evs.find(e => e.t === 'damage' && e.splash);
  assert.equal(d.target, 'p2:F-CL');
  // ADDENDUM 30: linear distance falloff — full pct at the burst centre, edge×pct at r (the neighbour sits part-way out)
  const nb = TR.unit(hit.rs, 'p2:F-CL'), dd = Math.hypot(nb.x - sp.at.x, nb.y - sp.at.y);
  const fo = sp.edge + (1 - sp.edge) * Math.max(0, 1 - dd / sp.r);
  assert.equal(d.dmg, Math.max(1, Math.round(main.dmg * X.CANNON.splash.pct / 100 * fo)));
  assert.equal(TR.unit(hit.rs, 'p2:F-CL').hp, 100 - d.dmg);
  assert.equal(TR.unit(hit.rs, 'p2:F-R').hp, 100); assert.equal(TR.unit(hit.rs, 'p1:F-R').hp, 100);
});

test('CANNON.dmgRt: real time takes its own cannonball % for units; turn play keeps the owner\'s DAMAGE.cannon', () => {
  const t = fresh(1), r = rt(1);
  put(t, 'p1:F-L', 300, 300); put(r, 'p1:F-L', 300, 300);   // in the open (no fort shelter)
  assert.equal(TR._.shotDmg(t, 'cannon', TR.unit(t, 'p1:F-L')), TR.dmgPts('cannon', 'foot'));
  assert.equal(TR.dmgPts('cannon', 'foot'), 50, 'the owner\'s ½ of a footman (turn play)');
  assert.equal(TR._.shotDmg(r, 'cannon', TR.unit(r, 'p1:F-L')), X.CANNON.dmgRt.foot);
  assert.equal(TR._.shotDmg(r, 'cannon', TR.unit(r, 'p1:H-L')), X.CANNON.dmgRt.horse);
  assert.equal(TR._.shotDmg(r, 'cannon', TR.unit(r, 'p1:CN-R')), TR.dmgPts('cannon', 'cannon'), 'a gun: not listed → DAMAGE.cannon');
});

test('RIDER_VS_SHOOTER: a rider charging a gunner or a gun adds it; foot / archers keep RIDER_VS_FOOT; a spear wall cancels', () => {
  const rs = rt();
  only(rs, ['p1:H-L', 'p2:G-L', 'p2:CN-L', 'p2:A-L']);
  put(rs, 'p2:G-L', 300, 600); put(rs, 'p1:H-L', 300, 600 - X.CONTACT + 10);
  let q = parts(rs, 'p1:H-L', 'p2:G-L');
  assert.equal(TR._.riderEdge(q.att, q.P, true, false), X.RIDER_VS_SHOOTER);
  put(rs, 'p2:G-L', 50, 900);
  put(rs, 'p2:CN-L', 300, 600);
  q = parts(rs, 'p1:H-L', 'p2:CN-L');
  assert.equal(q.P.mainKind, 'cannon');
  assert.equal(TR._.riderEdge(q.att, q.P, true, false), X.RIDER_VS_SHOOTER);
  put(rs, 'p2:CN-L', 550, 900); put(rs, 'p2:A-L', 300, 600);
  q = parts(rs, 'p1:H-L', 'p2:A-L');
  assert.equal(TR._.riderEdge(q.att, q.P, true, false), X.RIDER_VS_FOOT);
  assert.equal(TR._.riderEdge(q.att, q.P, true, true), 0);
});

test('grenadier gate rule: a grenadier storming an enemy-held fort ignores its terrain; a footman does not', () => {
  const rs = rt();
  const g = TR.unitsOf(rs, 'p1').find(u => u.type === 'grenadier');
  only(rs, [g.id, 'p1:F-L', 'p2:F-L']);
  const w = TR.island(rs, 'w'); w.owner = 'p2';
  put(rs, 'p2:F-L', w.x, w.y);
  put(rs, g.id, w.gates.p1.x, w.gates.p1.y - 40); put(rs, 'p1:F-L', w.gates.p1.x + 30, w.gates.p1.y - 40);
  assert.equal(parts(rs, g.id, 'gate:w').P.terrain, 0);
  assert.equal(parts(rs, 'p1:F-L', 'gate:w').P.terrain, X.TERRAIN.small);
  assert.equal(parts(rs, g.id, 'p2:F-L').P.terrain, 0, 'a holder inside too');
  X.GRENADIER.ignoresFortTerrain = false;
  try { assert.equal(parts(rs, g.id, 'gate:w').P.terrain, X.TERRAIN.small, 'the knob off'); } finally { X.GRENADIER.ignoresFortTerrain = true; }
});

test('AI buys know the squad and the caps: a full army buys nothing; a capped type falls back; every buy is valid', () => {
  const rs = rt(5, { ai: { p1: 'veteran', p2: 'veteran' } });
  rs.t = 20000;
  // fill p1 to CAPS.units with squads and singles
  for (let i = 0; i < 20; i++) {
    rs.elixir.p1 = 10;
    const t = ['foot', 'horse', 'archer'][i % 3];
    if (!why(rs, { kind: 'buy', side: 'p1', unit: t, pay: 'elixir' })) ok(rs, { kind: 'buy', side: 'p1', unit: t, pay: 'elixir' });
  }
  assert.equal(TR.unitsOf(rs, 'p1').filter(TR.mobile).length, X.CAPS.units);
  rs.elixir.p1 = X.ELIXIR.cap;
  const plan = AIT.plan(rs, 'p1', 'veteran').filter(i => i.kind === 'buy');
  assert.ok(plan.every(i => i.unit === 'cannon'), 'only a gun (outside CAPS.units) may still be bought: ' + JSON.stringify(plan));
  plan.forEach(i => assert.equal(why(rs, i), null));
});

test('storm: the charge reaches the enemy Camp (waves survive the rally span; members past the banner never walk back)', () => {
  const rs = rt(7);
  only(rs, ['p1:F-L', 'p1:F-CL', 'p1:H-CL', 'p1:F-C', 'p2:F-R']);
  ['p1:F-L', 'p1:F-CL', 'p1:H-CL', 'p1:F-C'].forEach((id, i) => { const u = TR.unit(rs, id); u.wing = 'C'; put(rs, id, 260 + i * 25, 640); });
  put(rs, 'p2:F-R', 550, 980);
  rs.islands.forEach(i => { i.owner = 'p1'; });
  ok(rs, { kind: 'flank', side: 'p1', lane: 'C', cmd: 'storm' });
  let hits = 0;
  for (let i = 0; i < 600 && !rs.over && !hits; i++) {
    const evs = ok(rs, { kind: 'tick', ms: X.TIME.stepMs });
    hits += evs.filter(e => e.t === 'campHit' && e.side === 'p2').length;
    // nobody of the storm walks back toward the own banner
    ['p1:F-L', 'p1:F-CL', 'p1:F-C'].forEach(id => { const a = TR.flankAction(rs, id); if (a && a.kind === 'post') assert.ok(a.to.y > 600, id + ' posts back to ' + JSON.stringify(a.to)); });
  }
  assert.ok(hits > 0, 'the storm struck the General within 60 s');
});
