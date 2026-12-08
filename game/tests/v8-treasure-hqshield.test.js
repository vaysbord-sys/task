'use strict';
/* V8 «Сокровища» / Treasure — HQ FIX (owner, after a browser match lost at 2:59 to ONE elephant rider while both towers stood):
   «башни прикрывают Ставку». The Ставка takes no damage while BOTH of its side's towers stand (STRUCT.hq.shield); the first
   enemy figure that reaches it raises { t:'hqShield' } once (the caption «Сначала снеси башню»); the first tower down raises
   { t:'hqOpen' } («Ставка открыта!»). The towers shoot an enemy AT an own structure first (up to gun.cover away), the General
   fights from inside his palisade (STRUCT.general), defenders on «Держать» / «Отступить» or at home answer an enemy at their
   structures (STRUCT.defend), and the AI / the flank storms go for a tower until the Ставка is open. */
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
const fell = (rs, side, k, by) => { const out = []; const S = st(rs, side, k); TR._.structHit(rs, S, by || (side === 'p1' ? 'p2' : 'p1'), null, 'cannon', S.hp + 1, out); return out; };

test('HQ FIX knobs: the shield is on, the towers cover the whole palisade, the General and the defenders have their blocks', () => {
  assert.equal(SK.hq.shield, true);
  assert.ok(SK.threat > 0 && SK.gun.cover >= SK.gun.range);
  // a figure anywhere in the threat ring of the Ставka is within cover of BOTH corner towers
  const far = Math.max(Math.hypot(SK.hq.x + SK.hq.r + SK.threat - SK.tower.L.x, 0), Math.hypot(SK.tower.R.x - (SK.hq.x - SK.hq.r - SK.threat), 0));
  assert.ok(SK.gun.cover >= far, 'cover ' + SK.gun.cover + ' ≥ ' + far);
  assert.ok(SK.general && SK.general.periodMs > 0 && SK.general.hit > 0 && SK.general.pct > 0);
  assert.ok(SK.defend && SK.defend.reach > 0);
});

test('HQ immune while both towers stand: no damage from cannon or melee, no target for orders or guns (why shield)', () => {
  const rs = rt(3);
  const hq = st(rs, 'p2', 'hq');
  assert.equal(TR.hqShielded(rs, 'p2'), true);
  const out = [];
  TR._.structHit(rs, hq, 'p1', 'p1:CN-L', 'cannon', 50, out);
  TR._.structHit(rs, hq, 'p1', 'p1:F-C', 'melee', 50, out);
  assert.equal(hq.hp, hq.hpMax, 'no damage');
  assert.ok(!out.some(e => e.t === 'towerHit'), 'no towerHit');
  assert.ok(!rs.over && !hq.down);
  assert.equal(rs.camps.p2.hp, TR.hpMax('general'), 'the General inside unhurt');
  // an order on the shielded Ставка is refused with a reason of its own; a tower is fine
  assert.equal(TR.check(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: 'hq:p2' }), 'shield');
  assert.equal(TR.check(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: 'camp:p2' }), 'shield', 'camp: = the Ставка');
  assert.equal(TR.check(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: 'tower:p2:L' }), null);
  // cannons never list it as a target
  assert.ok(!TR.fireTargets(rs, 'p1:CN-L').some(t => t.target === 'hq:p2'), 'not a gun target');
  // the turn mode / a shield switched off: the old open Ставка
  const S0 = SK.hq.shield; SK.hq.shield = false;
  try { assert.equal(TR.hqShielded(rs, 'p2'), false); TR._.structHit(rs, hq, 'p1', null, 'cannon', 20, []); assert.equal(hq.hp, hq.hpMax - 20); }
  finally { SK.hq.shield = S0; }
});

test('HQ opens when one tower falls: hqOpen once, then it takes damage and can fall (instant win)', () => {
  const rs = rt(4);
  const hq = st(rs, 'p2', 'hq');
  const out = fell(rs, 'p2', 'L', 'p1');
  const open = out.filter(e => e.t === 'hqOpen');
  assert.equal(open.length, 1);
  assert.deepEqual([open[0].id, open[0].side, open[0].lane, open[0].bySide], ['hq:p2', 'p2', 'L', 'p1']);
  assert.ok(out.findIndex(e => e.t === 'towerDown') < out.findIndex(e => e.t === 'hqOpen'), 'after the towerDown');
  assert.equal(TR.hqShielded(rs, 'p2'), false);
  assert.equal(TR.check(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: 'hq:p2' }), null, 'a legal target now');
  TR._.structHit(rs, hq, 'p1', null, 'cannon', 20, []);
  assert.equal(hq.hp, hq.hpMax - 20);
  // the second tower: no second hqOpen
  assert.ok(!fell(rs, 'p2', 'R', 'p1').some(e => e.t === 'hqOpen'));
  fell(rs, 'p2', 'hq', 'p1');
  assert.ok(rs.over && rs.over.winner === 'p1' && rs.over.reason === 'hq');
});

test('the first enemy at a shielded Ставка raises hqShield once (the caption «Сначала снеси башню»)', () => {
  const rs = rt(5);
  only(rs, ['p1:H-CL', 'p2:F-L']);
  const hq = st(rs, 'p2', 'hq');
  rs.flank.p1.C.cmd = 'hold'; rs.flank.p2.L.cmd = 'hold';
  put(rs, 'p2:F-L', 100, 600);
  const u = put(rs, 'p1:H-CL', hq.x, hq.y - hq.r - 30);
  const R0 = SK.gun.range, C0 = SK.gun.cover, G0 = SK.general.periodMs; SK.gun.range = 0; SK.gun.cover = 0; SK.general.periodMs = 0;
  let evs;
  try { evs = tick(rs, 3); u.x = hq.x; u.y = hq.y - hq.r - 30; evs = evs.concat(tick(rs, 20)); }
  finally { SK.gun.range = R0; SK.gun.cover = C0; SK.general.periodMs = G0; }
  const sh = evs.filter(e => e.t === 'hqShield');
  assert.equal(sh.length, 1, 'once');
  assert.deepEqual([sh[0].id, sh[0].side, sh[0].by, sh[0].bySide], ['hq:p2', 'p2', 'p1:H-CL', 'p1']);
  assert.equal(hq.hp, hq.hpMax);
});

test('the towers cover the Ставка: a lone rider at it is shot by BOTH towers (before a nearer non-threat figure)', () => {
  const rs = rt(6);
  only(rs, ['p1:H-CL', 'p1:F-L', 'p2:F-R']);
  const hq = st(rs, 'p2', 'hq'), L = st(rs, 'p2', 'L'), R = st(rs, 'p2', 'R');
  rs.flank.p1.C.cmd = 'hold'; rs.flank.p1.L.cmd = 'hold'; rs.flank.p2.R.cmd = 'hold';
  put(rs, 'p2:F-R', 500, 600);
  const face = TR.structFace(hq);
  // the rider stands at the far side of the palisade (out of the plain gun range of the left tower)
  const rider = put(rs, 'p1:H-CL', face.x + 60, face.y - 30);
  assert.ok(Math.hypot(rider.x - L.x, rider.y - L.y) > SK.gun.range, 'beyond the plain range of the left tower');
  // a decoy nearer the left tower, in plain range, NOT at a structure
  const decoy = put(rs, 'p1:F-L', L.x + 40, L.y - 230);
  assert.ok(!TR.threatOf(rs, 'p2', decoy) && Math.hypot(decoy.x - L.x, decoy.y - L.y) <= SK.gun.range);
  assert.ok(TR.threatOf(rs, 'p2', rider), 'the rider is at the Ставка');
  const G0 = SK.general.periodMs; SK.general.periodMs = 0;
  let fires = [];
  try {
    for (let i = 0; i < Math.ceil(SK.gun.reloadMs * 1.2 / step); i++) {
      rider.hp = 100; rider.x = face.x + 60; rider.y = face.y - 30; decoy.hp = 100; decoy.x = L.x + 40; decoy.y = L.y - 230;
      rider.order = null; decoy.order = null;
      fires = fires.concat(tick(rs, 1).filter(e => e.t === 'towerFire'));
    }
  } finally { SK.general.periodMs = G0; }
  const byL = fires.filter(e => e.id === L.id), byR = fires.filter(e => e.id === R.id);
  assert.ok(byL.length >= 1 && byR.length >= 1, 'both towers fire: ' + byL.length + ' / ' + byR.length);
  assert.ok(byL.every(e => e.target === rider.id), 'the left tower shoots the rider at the Ставка, not the nearer decoy');
  assert.ok(byR.every(e => e.target === rider.id));
});

test('a lone rider ordered onto an open Ставка (one tower down) dies to the other tower and the General before it can raze it', () => {
  const rs = rt(7);
  only(rs, ['p1:H-CL', 'p2:F-R']);
  fell(rs, 'p2', 'L', 'p1');                                          // open: only the right tower's gun is left
  const hq = st(rs, 'p2', 'hq');
  rs.flank.p1.C.cmd = 'hold'; rs.flank.p2.R.cmd = 'hold';
  put(rs, 'p2:F-R', 500, 600);
  const face = TR.structFace(hq);
  put(rs, 'p1:H-CL', face.x, face.y - 60);
  ok(rs, { kind: 'attack', side: 'p1', id: 'p1:H-CL', target: 'hq:p2' });
  const evs = tick(rs, 900);
  assert.ok(!TR.unit(rs, 'p1:H-CL'), 'the rider fell');
  assert.ok(hq.hp >= hq.hpMax * 0.8, 'the Ставка barely scratched: ' + hq.hp);
  assert.ok(evs.some(e => e.t === 'generalStrike'), 'the General fought');
  assert.ok(evs.some(e => e.t === 'towerFire' && e.target === 'p1:H-CL'));
});

test('the General strikes an enemy within his palisade (generalStrike → damage by general); never once fallen', () => {
  const rs = rt(8);
  only(rs, ['p1:F-C', 'p2:F-R']);
  const hq = st(rs, 'p2', 'hq');
  rs.flank.p1.C.cmd = 'hold'; rs.flank.p2.R.cmd = 'hold';
  put(rs, 'p2:F-R', 500, 600);
  const R0 = SK.gun.range, C0 = SK.gun.cover; SK.gun.range = 0; SK.gun.cover = 0;
  let evs = [];
  try {
    for (let i = 0; i < Math.ceil(SK.general.periodMs * 4.2 / step); i++) {
      const u = TR.unit(rs, 'p1:F-C'); if (!u) break;
      u.hp = 100; u.x = hq.x; u.y = hq.y - hq.r - 20; u.order = null;
      evs = evs.concat(tick(rs, 1));
    }
  } finally { SK.gun.range = R0; SK.gun.cover = C0; }
  const gs = evs.filter(e => e.t === 'generalStrike');
  assert.ok(gs.length >= 3 && gs.length <= 5, 'about once a period: ' + gs.length);
  assert.ok(gs.every(e => e.side === 'p2' && e.target === 'p1:F-C'));
  const hits = gs.filter(e => e.hit).length;
  const dmg = evs.filter(e => e.t === 'damage' && e.by === 'general');
  assert.equal(dmg.length, hits);
  dmg.forEach(e => assert.equal(e.dmg, Math.round(TR.dmgPts('melee', 'foot') * SK.general.pct / 100)));
  // fallen: silent
  const rs2 = rt(8); only(rs2, ['p1:F-C', 'p2:F-R']); rs2.camps.p2.fallen = true;
  const u2 = put(rs2, 'p1:F-C', hq.x, hq.y - hq.r - 20); rs2.flank.p1.C.cmd = 'hold';
  const out = []; for (let i = 0; i < 40; i++) TR._.generalStrike(rs2, 'p2', out);
  assert.ok(!out.length && u2.hp === 100);
});

test('defenders on «Держать» / at home answer an enemy at their structures', () => {
  const rs = rt(9);
  only(rs, ['p1:H-CL', 'p2:F-L', 'p2:F-CL']);
  const T = st(rs, 'p2', 'L');
  rs.flank.p1.C.cmd = 'hold'; rs.flank.p2.L.cmd = 'hold'; rs.flank.p2.C.cmd = 'attack';
  const rider = put(rs, 'p1:H-CL', T.x + 40, T.y - T.r - 30);
  const hold = put(rs, 'p2:F-L', 100, 1000 - 360);                     // a holding footman far up its line (own y 360)
  const home = put(rs, 'p2:F-CL', 200, 1000 - 120);                    // an attacking one still at home (own y 120)
  assert.ok(TR.threatOf(rs, 'p2', rider));
  const fa = TR._.flankAction(rs, hold), fb = TR._.flankAction(rs, home);
  assert.deepEqual([fa.kind, fa.target], ['fight', rider.id], 'the holding footman goes for the raider');
  assert.deepEqual([fb.kind, fb.target], ['fight', rider.id], 'the one at home too');
  // no raider at a structure: business as usual (the holder keeps its post)
  rider.x = 300; rider.y = 500;
  assert.notEqual((TR._.flankAction(rs, hold) || {}).target, rider.id);
});

test('AI targets towers first: while the Ставка is shielded no plan names it; once a tower falls the centre storms it', () => {
  const rs = rt(14, { ai: { p1: 'veteran', p2: 'veteran' } });
  rs.islands.forEach(i => { i.owner = 'p1'; });                      // every fort p1's: its flanks siege
  rs.t = 200000;
  let named = 0, storms = 0, towers = 0;
  for (let k = 0; k < 40; k++) {
    const ins = AIT.plan(rs, 'p1', 'veteran');
    ins.forEach(i => {
      if (typeof i.target === 'string' && /^(hq|camp):p2$/.test(i.target)) named++;
      if (typeof i.target === 'string' && /^tower:p2/.test(i.target)) towers++;
      if (i.kind === 'flank' && i.cmd === 'storm') storms++;
    });
    ins.forEach(i => { if (!rs.over) TR.apply(rs, i); });
    ['L', 'C', 'R'].forEach(l => { const o = rs.flank.p1[l].objective; if (o && /^(hq|camp):p2$/.test(o)) named++; });
    tick(rs, 10);
    if (!TR.hqShielded(rs, 'p2')) break;
  }
  assert.equal(named, 0, 'nothing went for the shielded Ставка');
  assert.ok(storms + towers > 0, 'the AI went for the towers');
  // flank objectives: the centre storm is a tower; with a tower down it turns on the Ставка
  const rs2 = rt(15); rs2.islands.forEach(i => { i.owner = 'p1'; });
  ok(rs2, { kind: 'flank', side: 'p1', lane: 'C', cmd: 'storm' });
  assert.match(rs2.flank.p1.C.objective, /^tower:p2:[LR]$/);
  fell(rs2, 'p2', 'R', 'p1');
  tick(rs2, 2);
  assert.equal(rs2.flank.p1.C.objective, 'hq:p2', 'the open Ставка');
  // AI v AI: every structure hit on a Ставка comes after a tower of its side fell
  const m = TR.create({ seed: 31, rt: true, ai: { p1: 'veteran', p2: 'veteran' }, human: [] });
  let think = 0, bad = 0, hits = 0;
  for (let g = 0; g < 3000 && !m.over; g++) {
    if (m.t >= think) { think = m.t + 1000; ['p1', 'p2'].forEach(s => AIT.plan(m, s, 'veteran').forEach(i => { if (!m.over) TR.apply(m, i); })); }
    if (m.over) break;
    TR.apply(m, { kind: 'tick', ms: step }).events.forEach(e => {
      if (e.t !== 'towerHit') return;
      hits++;
      if (e.kind === 'hq' && !m.structs[e.side].L.down && !m.structs[e.side].R.down) bad++;
    });
  }
  assert.ok(hits > 0, 'structures were hit');
  assert.equal(bad, 0);
});
