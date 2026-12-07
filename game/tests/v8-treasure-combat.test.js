'use strict';
/* V8 «Сокровища» / Treasure — combat (js/treasure.js): the d20 bonus table, exact odds (400-cell enumeration), nat 20 / nat 1 /
   clash, casualties 1 + floor(m / 5) capped at 4, the narrow-win cost; one figure = one unit: riders (2 hits, power 2 in the
   open) and the spear wall, riders count 1 at gates and the Camp, the gate cap, terrain (the Camp loses its bonus at SUDDEN),
   joiners; every fight event carries both sides in full for the dice animation (units with art and power, force, bonus,
   terrain, the individual d20 roll and total, the result); the kill bounty; a cart destroyed in melee offloads its 4
   passengers; a gate win (enter, capture, the far guards surrender), the walk-in into an empty fort, and retreat. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, firstSeed } = require('./v8-treasure-helpers.js');

test('bonus table', () => {
  assert.deepEqual(X.BONUS, [0, 0, 5, 8, 10, 12, 13, 14, 15, 16, 17, 17, 18, 19, 19, 20, 20]);
  assert.equal(TR.bonus(0), 0); assert.equal(TR.bonus(1), 0); assert.equal(TR.bonus(2), 5);
  assert.equal(TR.bonus(10), 17); assert.equal(TR.bonus(16), 20); assert.equal(TR.bonus(40), 20); assert.equal(TR.bonus(-3), 0);
});

test('odds: exact values (win / clash) from the 400-cell enumeration', () => {
  const cases = [[8, 0, 0.7675], [8, 5, 0.605], [17, 14, 0.605], [13, 9, 0.6425], [8, 10, 0.3925]];
  cases.forEach(([a, d, w]) => assert.ok(Math.abs(TR.odds(a, d).win - w) < 1e-9, a + ' v ' + d + ' = ' + TR.odds(a, d).win));
  const e = TR.odds(0, 0);
  assert.ok(Math.abs(e.win - 0.475) < 1e-9); assert.ok(Math.abs(e.clash - 0.05) < 1e-9); assert.ok(Math.abs(e.lose - 0.475) < 1e-9);
  const o = TR.odds(12, 7); assert.ok(Math.abs(o.win + o.clash + o.lose - 1) < 1e-12);
});

test('dice: nat 20 always wins (margin ≥ 1), nat 1 always loses, 20 v 20 is a clash', () => {
  const r = TR._.resOf;
  assert.equal(r(20, 5, 0, 18), 1);
  assert.ok(r(20, 2, 10, 0) > 1);
  assert.equal(r(1, 19, 18, 0), -1);
  assert.equal(r(5, 1, 0, 18), 1);
  assert.equal(r(20, 20, 0, 0), 0);
  assert.equal(r(10, 10, 3, 3), 0);
  assert.equal(r(1, 1, 5, 0), 5);
});

test('casualties: 1 + floor(m / 5), capped at 4', () => {
  assert.deepEqual([1, 4, 5, 9, 10, 14, 15, 30].map(TR._.loserHits), [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('fight events: both sides in full for the dice (units, force, bonus, terrain, roll, total, result); hits follow the margin', () => {
  let n = 0, narrow = 0;
  for (let s = 1; s <= 60; s++) {
    const rs = fresh(s);
    only(rs, ['p1:F-L', 'p1:F-CL', 'p2:F-R']);
    put(rs, 'p1:F-L', 300, 400); put(rs, 'p1:F-CL', 360, 380); put(rs, 'p2:F-R', 300, 460);
    const ev = ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-R' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    assert.ok(f, 'fight');
    ['id', 'att', 'def', 'attSide', 'defSide', 'target', 'joinA', 'joinD', 'Fa', 'Fd', 'bA', 'bD', 'terrain', 'spear', 'faces', 'totals', 'res',
      'winner', 'result', 'm', 'hitsAtt', 'hitsDef', 'p', 'sides', 'killedAtt', 'killedDef', 'big'].forEach(k => assert.ok(k in f, k));
    assert.equal(f.res, TR._.resOf(f.faces[0], f.faces[1], f.bA, f.bD + f.terrain));
    assert.equal(f.result, f.winner || 'clash');
    const A = f.sides.att, D = f.sides.def;
    assert.equal(A.side, 'p1'); assert.equal(D.side, 'p2');
    assert.equal(A.roll, f.faces[0]); assert.equal(D.roll, f.faces[1]);
    assert.equal(A.total, A.roll + A.bonus); assert.equal(D.total, D.roll + D.bonus + D.terrain);
    assert.equal(A.total, f.totals.att); assert.equal(D.total, f.totals.def);
    assert.equal(A.bonus, TR.bonus(A.F)); assert.equal(D.bonus, TR.bonus(D.F));
    assert.deepEqual(A.units.map(u => u.id), ['p1:F-L', 'p1:F-CL']);
    assert.deepEqual(D.units.map(u => u.id), ['p2:F-R']);
    A.units.concat(D.units).forEach(u => { assert.ok(u.art); assert.equal(u.power, 1); assert.equal(u.type, 'foot'); });
    assert.equal(A.F, 2); assert.equal(D.F, 1);
    if (f.winner === 'att') { assert.equal(f.hitsDef, TR._.loserHits(f.m)); assert.equal(f.hitsAtt, f.m <= X.HITS.narrow ? 1 : 0); if (f.m <= 2) narrow++; }
    else if (f.winner === 'def') { assert.equal(f.hitsAtt, TR._.loserHits(f.m)); assert.equal(f.hitsDef, f.m <= X.HITS.narrow ? 1 : 0); }
    else { assert.equal(f.hitsAtt, 1); assert.equal(f.hitsDef, 1); }
    n++;
  }
  assert.equal(n, 60);
  assert.ok(narrow > 0);
});

test('riders: 2 hits, one figure; power 2 in the open; the spear wall (≥ 3 foot defending in the open) blocks them to 1', () => {
  const rs = fresh(1);
  only(rs, ['p1:H-C', 'p2:F-L', 'p2:F-C', 'p2:F-R']);
  put(rs, 'p1:H-C', 300, 400); put(rs, 'p2:F-C', 300, 460); put(rs, 'p2:F-L', 240, 480); put(rs, 'p2:F-R', 360, 480);
  assert.equal(TR.men(TR.unit(rs, 'p1:H-C')), 1);
  let pv = TR.preview(rs, 'p1:H-C', 'p2:F-C');
  assert.equal(pv.spear, true); assert.equal(pv.aF, 1); assert.equal(pv.dF, 3);
  put(rs, 'p2:F-L', 30, 900); put(rs, 'p2:F-R', 570, 900);
  pv = TR.preview(rs, 'p1:H-C', 'p2:F-C');
  assert.equal(pv.spear, false); assert.equal(pv.aF, 2); assert.equal(pv.dF, 1);
});

test('gates: guards fight as a stack, riders count 1, the gate cap, terrain big +4 / small +2', () => {
  const rs = fresh(2);
  only(rs, ['p1:H-L', 'p1:F-L']);
  const g = TR.island(rs, 'big').gates.p1;
  put(rs, 'p1:H-L', g.x, g.y - 60); put(rs, 'p1:F-L', 30, 30);
  let pv = TR.preview(rs, 'p1:H-L', 'gate:big');
  assert.equal(pv.aF, 1); assert.equal(pv.dF, 2); assert.equal(pv.terrain, X.TERRAIN.big); assert.equal(pv.gate, true);
  const w = TR.island(rs, 'w').gates.p1;
  put(rs, 'p1:H-L', w.x, w.y - 60);
  pv = TR.preview(rs, 'p1:H-L', 'gate:w');
  assert.equal(pv.dF, 1); assert.equal(pv.terrain, X.TERRAIN.small);
  // the cap: a crowd at a gate counts at most CAP.gate
  const r2 = fresh(3);
  r2.purse.p1 = 99;
  r2.units.filter(u => u.side === 'p1' && TR.mobile(u)).forEach((u, i) => { u.x = 240 + (i % 5) * 30; u.y = 340 + Math.floor(i / 5) * 20; });
  const cart = TR.unit(r2, 'p1:CT-L');
  const p2 = TR.preview(r2, 'p1:CT-L', 'gate:big');
  assert.ok(p2.joinA.length >= 5);
  assert.ok(p2.aF <= X.CAP.gate);
  assert.ok(cart);
});

test('the Camp: the General + helpers, riders count 1, camp terrain until SUDDEN, then campLate', () => {
  const rs = fresh(3);
  only(rs, ['p1:H-L', 'p2:CN-L']);
  const cp = rs.camps.p2;
  put(rs, 'p1:H-L', cp.x, cp.y - 70);
  let pv = TR.preview(rs, 'p1:H-L', 'camp:p2');
  assert.equal(pv.aF, 1); assert.equal(pv.dF, X.POWER.general); assert.equal(pv.terrain, X.TERRAIN.camp);
  rs.round = X.TURNS.sudden;
  pv = TR.preview(rs, 'p1:H-L', 'camp:p2');
  assert.equal(pv.terrain, X.TERRAIN.campLate);
  const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'camp:p2' }).concat(ok(rs, { kind: 'endTurn' }));
  const f = ev.find(e => e.t === 'fight');
  assert.equal(f.target, 'camp:p2');
  assert.equal(f.sides.def.units[0].type, 'general');
  if (f.winner === 'att') assert.equal(rs.camps.p2.hp, Math.max(0, X.HP.camp - f.hitsDef));
});

test('joiners: once per turn (the attacker acts, a defender helps once), greedy in command order', () => {
  const rs = fresh(4);
  only(rs, ['p1:F-L', 'p1:F-R', 'p1:F-C', 'p2:F-L', 'p2:F-R']);
  put(rs, 'p2:F-L', 250, 400); put(rs, 'p2:F-R', 350, 400);
  put(rs, 'p1:F-L', 250, 340); put(rs, 'p1:F-R', 350, 340); put(rs, 'p1:F-C', 300, 320);
  ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-L' });
  const pv = TR.preview(rs, 'p1:F-R', 'p2:F-R');
  assert.ok(pv.joinA.indexOf('p1:F-C') < 0, 'F-C already joins F-L\'s fight');
  const pv0 = TR.preview(rs, 'p1:F-L', 'p2:F-L');
  assert.ok(pv0.joinA.indexOf('p1:F-C') >= 0, 'the first command takes the shared helper');
});

test('kill bounty: the winner of a melee earns BOUNTY per kill; guards killed pay too; kills by NPC guards pay no one', () => {
  const v = firstSeed(1, 120, s => {
    const rs = fresh(s);
    only(rs, ['p1:F-L', 'p1:F-CL', 'p1:F-C', 'p2:F-R']);
    put(rs, 'p1:F-L', 300, 400); put(rs, 'p1:F-CL', 360, 380); put(rs, 'p1:F-C', 240, 380); put(rs, 'p2:F-R', 300, 460);
    const p0 = rs.purse.p1;
    const ev = ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-R' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    return f.winner === 'att' && f.killedDef.length ? { rs, ev, p0 } : null;
  });
  assert.ok(v);
  const b = v.ev.find(e => e.t === 'bounty');
  assert.equal(b.side, 'p1'); assert.equal(b.kind, 'foot'); assert.equal(b.gold, X.BOUNTY.foot);
  assert.equal(v.rs.stats.p1.bounty, X.BOUNTY.foot);
  assert.equal(v.rs.banked.p1, 0, 'a bounty goes to the purse, not the banked loot');
  const g = firstSeed(1, 120, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p1:F-L', 'p1:F-CL']);
    const isl = TR.island(rs, 'w');
    put(rs, 'p1:H-L', isl.gates.p1.x, isl.gates.p1.y - 60); put(rs, 'p1:F-L', isl.gates.p1.x + 40, isl.gates.p1.y - 70); put(rs, 'p1:F-CL', 30, 30);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:w' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    return f && f.winner === 'att' ? ev : null;
  });
  const gb = g.filter(e => e.t === 'bounty');
  assert.ok(gb.length && gb.every(e => e.kind === 'guard' && e.side === 'p1'));
  const lost = firstSeed(1, 120, s => {
    const rs = fresh(s);
    only(rs, ['p1:F-L', 'p2:F-R']);
    const isl = TR.island(rs, 'big');
    put(rs, 'p1:F-L', isl.gates.p1.x, isl.gates.p1.y - 60); put(rs, 'p2:F-R', 30, 970);
    const ev = ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'gate:big' }).concat(ok(rs, { kind: 'endTurn' }));
    return ev.some(e => e.t === 'casualty' && e.id === 'p1:F-L' && e.killed) ? ev : null;
  });
  assert.ok(lost);
  assert.ok(!lost.some(e => e.t === 'bounty'), 'no one is paid for a unit the guards killed');
});

test('a cart destroyed in melee offloads its 4 passengers as infantry', () => {
  const v = firstSeed(1, 200, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p1:H-C', 'p1:H-R', 'p1:F-L', 'p2:CT-L']);
    put(rs, 'p2:CT-L', 300, 460); TR.unit(rs, 'p2:CT-L').hp = 1;
    put(rs, 'p1:H-L', 300, 400); put(rs, 'p1:H-C', 240, 390); put(rs, 'p1:H-R', 360, 390); put(rs, 'p1:F-L', 300, 340);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:CT-L' }).concat(ok(rs, { kind: 'endTurn' }));
    return ev.find(e => e.t === 'wreck') ? { rs, ev } : null;
  });
  assert.ok(v);
  const w = v.ev.find(e => e.t === 'wreck');
  assert.equal(w.crew.length, X.PASSENGERS);
  w.crew.forEach(id => { const u = TR.unit(v.rs, id); assert.equal(u.type, 'foot'); assert.equal(u.side, 'p2'); });
  assert.ok(v.ev.some(e => e.t === 'bounty' && e.kind === 'cart' && e.side === 'p1'));
  assert.equal(v.ev.find(e => e.t === 'fight').wrecked, true);
});

test('a gate win: enter, capture, the far guards surrender', () => {
  const v = firstSeed(1, 80, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p1:F-L', 'p2:CN-L']);
    const isl = TR.island(rs, 'w'); isl.guards.p1 = 1;
    put(rs, 'p1:H-L', isl.gates.p1.x, isl.gates.p1.y - 60);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:w' }).concat(ok(rs, { kind: 'endTurn' }));
    return ev.find(e => e.t === 'capture') ? { rs, ev } : null;
  });
  assert.ok(v);
  const isl = TR.island(v.rs, 'w');
  assert.equal(isl.owner, 'p1');
  assert.equal(isl.guards.p2, 0);
  assert.ok(v.ev.some(e => e.t === 'enter'));
  assert.ok(v.ev.some(e => e.t === 'surrender'));
});

test('walk-in: a fort with no guards left is entered and captured without a fight', () => {
  const rs = fresh(5);
  only(rs, ['p1:H-L', 'p2:CN-L']);
  const isl = TR.island(rs, 'w'); isl.guards.p1 = 0;
  put(rs, 'p1:H-L', isl.gates.p1.x, isl.gates.p1.y - 60);
  const pv = TR.preview(rs, 'p1:H-L', 'gate:w');
  assert.equal(pv.walkIn, true); assert.equal(pv.win, 1);
  const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:w' }).concat(ok(rs, { kind: 'endTurn' }));
  assert.ok(!ev.some(e => e.t === 'fight'));
  assert.equal(isl.owner, 'p1');
});

test('retreat: a surviving losing unit steps back toward its own edge', () => {
  const v = firstSeed(1, 120, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p2:H-R']);
    put(rs, 'p1:H-L', 300, 400); put(rs, 'p2:H-R', 300, 460);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:H-R' }).concat(ok(rs, { kind: 'endTurn' }));
    const r = ev.find(e => e.t === 'retreat');
    return r ? { rs, r } : null;
  });
  assert.ok(v);
  const u = TR.unit(v.rs, v.r.id);
  if (u.side === 'p2') assert.ok(u.y > 460 - 1); else assert.ok(u.y < 400 + 1);
});
