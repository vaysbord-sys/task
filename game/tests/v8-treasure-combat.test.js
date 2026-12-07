'use strict';
/* V8 «Сокровища» / Treasure — combat (js/treasure.js): the bonus table, exact odds (400-cell enumeration), nat 20 / nat 1 / clash,
   casualties 1 + floor(m / 5) capped at 4, the narrow-win cost, riders (2 hp, 1 man) and the spear wall, riders count 1 at gates
   and the Camp, force caps 16 / 10, terrain (the Camp loses its bonus at SUDDEN), joiners, a cannon captured in melee,
   a gate win (enter, capture, the far guards surrender), the walk-in into an empty fort, and retreat. */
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
  const h = TR._.loserHits;
  assert.deepEqual([1, 4, 5, 9, 10, 14, 15, 30].map(h), [1, 1, 2, 2, 3, 3, 4, 4]);
});

function duel(seed, setup) {
  const rs = fresh(seed);
  setup(rs);
  return rs;
}
test('fight events: hits follow the margin; a narrow win costs the winner 1; a clash costs 1 each', () => {
  let n = 0, narrow = 0, clash = 0;
  for (let s = 1; s <= 80; s++) {
    const rs = duel(s, r => { only(r, ['p1:F-L', 'p2:F-R']); put(r, 'p1:F-L', 300, 400); put(r, 'p2:F-R', 300, 460); });
    const ev = ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-R' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    assert.ok(f, 'fight');
    ['id', 'att', 'def', 'attSide', 'defSide', 'target', 'joinA', 'joinD', 'Fa', 'Fd', 'bA', 'bD', 'terrain', 'spear', 'faces', 'totals', 'res', 'winner', 'm', 'hitsAtt', 'hitsDef', 'big']
      .forEach(k => assert.ok(k in f, k));
    assert.equal(f.res, TR._.resOf(f.faces[0], f.faces[1], f.bA, f.bD + f.terrain));
    if (f.winner === 'att') { assert.equal(f.hitsDef, TR._.loserHits(f.m)); assert.equal(f.hitsAtt, f.m <= X.HITS.narrow ? 1 : 0); if (f.m <= 2) narrow++; }
    else if (f.winner === 'def') { assert.equal(f.hitsAtt, TR._.loserHits(f.m)); assert.equal(f.hitsDef, f.m <= X.HITS.narrow ? 1 : 0); }
    else { assert.equal(f.hitsAtt, 1); assert.equal(f.hitsDef, 1); clash++; }
    n++;
  }
  assert.equal(n, 80);
  assert.ok(narrow > 0 && clash >= 0);
});

test('riders: 2 hp a man; the spear wall (≥ 3 foot men defending in the open) blocks them to 1', () => {
  const rs = fresh(1);
  only(rs, ['p1:H-C', 'p2:F-C', 'p2:CN-C']);
  put(rs, 'p1:H-C', 300, 400); put(rs, 'p2:F-C', 300, 460);
  assert.equal(TR.men(TR.unit(rs, 'p1:H-C')), 2);
  let pv = TR.preview(rs, 'p1:H-C', 'p2:F-C');
  assert.equal(pv.spear, true); assert.equal(pv.aF, 2); assert.equal(pv.dF, 4);
  TR.unit(rs, 'p2:F-C').hp = 2;
  pv = TR.preview(rs, 'p1:H-C', 'p2:F-C');
  assert.equal(pv.spear, false); assert.equal(pv.aF, 4); assert.equal(pv.dF, 2);
});

test('force caps: 16 in the open, 10 at a gate; riders count 1 at a gate; terrain big +4', () => {
  const rs = fresh(2);
  only(rs, ['p1:H-L', 'p1:H-C', 'p1:H-R', 'p1:F-L', 'p1:F-R', 'p2:H-C']);
  put(rs, 'p2:H-C', 300, 300);
  put(rs, 'p1:H-C', 300, 240); put(rs, 'p1:H-L', 240, 260); put(rs, 'p1:H-R', 360, 260); put(rs, 'p1:F-L', 200, 230); put(rs, 'p1:F-R', 400, 230);
  let pv = TR.preview(rs, 'p1:H-C', 'p2:H-C');
  assert.equal(pv.joinA.length, 4);
  assert.equal(pv.aF, X.CAP.open);
  // at the big gate: guards 4, riders blocked, cap 10, terrain +4
  const g = TR.island(rs, 'big').gates.p1;
  only(rs, ['p1:H-L']); put(rs, 'p1:H-L', g.x, g.y - 60);
  pv = TR.preview(rs, 'p1:H-L', 'gate:big');
  assert.equal(pv.aF, 3); assert.equal(pv.dF, 4); assert.equal(pv.terrain, X.TERRAIN.big); assert.equal(pv.gate, true);
});

test('the Camp: General 2 + helpers, riders count 1, +4 terrain until SUDDEN, then 0', () => {
  const rs = fresh(3);
  only(rs, ['p1:H-L', 'p2:CN-C']);
  const cp = rs.camps.p2;
  put(rs, 'p1:H-L', cp.x, cp.y - 70);
  let pv = TR.preview(rs, 'p1:H-L', 'camp:p2');
  assert.equal(pv.aF, 3); assert.equal(pv.dF, X.POWER.general); assert.equal(pv.terrain, X.TERRAIN.camp);
  rs.round = X.TURNS.sudden;
  pv = TR.preview(rs, 'p1:H-L', 'camp:p2');
  assert.equal(pv.terrain, X.TERRAIN.campLate);
  const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'camp:p2' }).concat(ok(rs, { kind: 'endTurn' }));
  const f = ev.find(e => e.t === 'fight');
  assert.equal(f.target, 'camp:p2');
  if (f.winner === 'att') assert.equal(rs.camps.p2.hp, X.HP.camp - Math.min(X.HP.camp, f.hitsDef));
});

test('joiners: once per turn (the attacker acts, a defender helps once), greedy in command order', () => {
  const rs = fresh(4);
  only(rs, ['p1:F-L', 'p1:F-R', 'p1:F-C', 'p2:F-L', 'p2:F-R']);
  put(rs, 'p2:F-L', 250, 400); put(rs, 'p2:F-R', 350, 400);
  put(rs, 'p1:F-L', 250, 340); put(rs, 'p1:F-R', 350, 340); put(rs, 'p1:F-C', 300, 320);
  ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-L' });
  const pv = TR.preview(rs, 'p1:F-R', 'p2:F-R');
  // F-C already joins F-L's fight (greedy, command order), so it can't join F-R's
  assert.ok(pv.joinA.indexOf('p1:F-C') < 0);
  const pv0 = TR.preview(rs, 'p1:F-L', 'p2:F-L');
  assert.ok(pv0.joinA.indexOf('p1:F-C') >= 0, 'the first command takes the shared helper');
});

test('a cannon is captured in melee', () => {
  const v = firstSeed(1, 60, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p2:CN-C']);
    put(rs, 'p2:CN-C', 300, 500 + 200); put(rs, 'p1:H-L', 300, 640);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:CN-C' }).concat(ok(rs, { kind: 'endTurn' }));
    return ev.find(e => e.t === 'cannonTaken') ? rs : null;
  });
  assert.ok(v);
  assert.ok(TR.unitsOf(v, 'p1').some(u => u.type === 'cannon'));
});

test('a gate win: enter, capture, the far guards surrender', () => {
  const v = firstSeed(1, 80, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p1:F-L', 'p2:CN-C']);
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
  only(rs, ['p1:H-L', 'p2:CN-C']);
  const isl = TR.island(rs, 'w'); isl.guards.p1 = 0;
  put(rs, 'p1:H-L', isl.gates.p1.x, isl.gates.p1.y - 60);
  const pv = TR.preview(rs, 'p1:H-L', 'gate:w');
  assert.equal(pv.walkIn, true); assert.equal(pv.win, 1);
  const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:w' }).concat(ok(rs, { kind: 'endTurn' }));
  assert.ok(!ev.some(e => e.t === 'fight'));
  assert.equal(isl.owner, 'p1');
});

test('retreat: a surviving losing squad steps back toward its own edge', () => {
  const v = firstSeed(1, 80, s => {
    const rs = fresh(s);
    only(rs, ['p1:F-L', 'p2:F-R']);
    put(rs, 'p1:F-L', 300, 400); put(rs, 'p2:F-R', 300, 460);
    const ev = ok(rs, { kind: 'attack', id: 'p1:F-L', target: 'p2:F-R' }).concat(ok(rs, { kind: 'endTurn' }));
    const r = ev.find(e => e.t === 'retreat');
    return r ? { rs, r } : null;
  });
  assert.ok(v);
  const u = TR.unit(v.rs, v.r.id);
  if (u) {
    if (u.side === 'p2') assert.ok(u.y > 460 - 1); else assert.ok(u.y < 400 + 1);
  }
});
