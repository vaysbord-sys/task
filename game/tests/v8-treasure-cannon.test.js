'use strict';
/* V8 «Сокровища» / Treasure — cannons (js/treasure.js): p at d = 333 / 500 / 666 = 80 / 60 / 40, cap 80 under 333, out of range,
   cover −15, cart +10, the clamp, reload (fires every other own turn), move-or-fire; addenda A + B: two gunners per cannon
   (left / right of the barrel, 1 hit each), the three crew states — 2 gunners 'ready' (moves + fires), 1 'anchored' (fires,
   cannot move), 0 'silenced' (neither) — the gun itself a separate target with HP.cannon hits (a wreck frees its gunners as
   infantry), re-crewing; a cart destroyed by fire offloads its 4 passengers, a guard stack loses 1, the Camp loses 1. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass, firstSeed } = require('./v8-treasure-helpers.js');

function range(d) {
  const rs = fresh(1);
  only(rs, ['p1:CN-L', 'p1:G-L1', 'p1:G-L2', 'p2:F-C']);
  put(rs, 'p1:CN-L', 180, 50); put(rs, 'p2:F-C', 180, 50 + d); // x = 180: clear of every fort
  return TR.shotOdds(rs, 'p1:CN-L', 'p2:F-C');
}
test('the owner curve: 80 / 60 / 40 at 333 / 500 / 666, cap 80 closer, out of range past 666', () => {
  assert.equal(range(333).p, 80);
  assert.equal(range(500).p, 60);
  assert.equal(range(666).p, 40);
  assert.equal(range(666).inRange, true);
  assert.equal(range(100).p, 80);
  assert.equal(range(700).inRange, false);
});

test('mods: cover −15 (a gate, or a unit inside a fort), cart +10, clamp 10–90', () => {
  const rs = fresh(2);
  only(rs, ['p1:CN-L', 'p1:G-L1', 'p1:G-L2', 'p2:CT-L', 'p2:F-C']);
  put(rs, 'p1:CN-L', 300, 300);
  put(rs, 'p2:CT-L', 300, 400);
  let so = TR.shotOdds(rs, 'p1:CN-L', 'p2:CT-L');
  assert.equal(so.cart, true); assert.equal(so.p, X.CANNON.cap); // 80 + 10 = 90 → cap 90
  put(rs, 'p2:CT-L', 300, 300 + 500);
  so = TR.shotOdds(rs, 'p1:CN-L', 'p2:CT-L');
  assert.equal(so.p, 70);
  const big = TR.island(rs, 'big');
  so = TR.shotOdds(rs, 'p1:CN-L', 'gate:big');
  assert.equal(so.cover, true); assert.equal(so.mods, X.CANNON.cover + (X.CANNON.guard || 0));
  assert.equal(so.p, Math.max(X.CANNON.min, Math.min(X.CANNON.cap, so.base + so.mods)));
  big.owner = 'p2'; put(rs, 'p2:F-C', big.x, big.y);
  so = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-C');
  assert.equal(so.cover, true);
});

test('the start: the flank cannons reach their small forts (62 %), nothing reaches the enemy line', () => {
  const rs = fresh(3);
  const w = TR.shotOdds(rs, 'p1:CN-L', 'gate:w'), e = TR.shotOdds(rs, 'p1:CN-R', 'gate:e');
  assert.ok(w.inRange); assert.equal(w.p, 62); assert.equal(e.p, 62);
  const ts = TR.fireTargets(rs, 'p1:CN-L').map(t => t.target);
  assert.ok(ts.indexOf('gate:w') >= 0);
  assert.ok(!ts.some(t => t.indexOf('p2:') === 0));
});

test('fire targets: the gun and each of its gunners are separate targets', () => {
  const rs = fresh(4);
  put(rs, 'p1:CN-L', 80, 400);
  rs.units.filter(u => u.side === 'p2' && (u.cannon === 'p2:CN-L' || u.id === 'p2:CN-L')).forEach(u => { u.y = u.y - 300; });
  const ts = TR.fireTargets(rs, 'p1:CN-L').map(t => t.target);
  ['p2:CN-L', 'p2:G-L1', 'p2:G-L2'].forEach(t => assert.ok(ts.indexOf(t) >= 0, t));
});

test('reload: a cannon fires every other own turn; a fired cannon cannot move', () => {
  const rs = fresh(4);
  ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'gate:w' });
  assert.equal(TR.canFire(rs, 'p1:CN-L'), 'reload');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 150 } }), 'fired');
  pass(rs);
  assert.equal(TR.canFire(rs, 'p1:CN-L'), 'reload');
  pass(rs);
  assert.equal(TR.canFire(rs, 'p1:CN-L'), null);
});

function hitWith(setup, cannon, target, tries) {
  for (let s = 1; s < (tries || 120); s++) {
    const rs = fresh(s);
    setup(rs);
    const ev = ok(rs, { kind: 'fire', cannon, target });
    const f = ev.find(e => e.t === 'fire');
    if (f.hit) return { rs, ev };
  }
  return null;
}
/** p2's left cannon (and its two gunners) brought within close range of p1's left cannon */
function closeGuns(rs) {
  if (TR.unit(rs, 'p1:CN-L')) put(rs, 'p1:CN-L', 80, 300);
  const c = TR.unit(rs, 'p2:CN-L');
  c.y = 600; c.gunners.forEach((g, i) => { const u = TR.unit(rs, g), sp = TR.gunnerSpot(c, i); u.x = sp.x; u.y = sp.y; });
}

test('crew states: 2 gunners ready → 1 anchored (fires, cannot move) → 0 silenced (no fire, no move)', () => {
  // the first gunner falls to a shot: anchored
  const a = hitWith(closeGuns, 'p1:CN-L', 'p2:G-L1');
  assert.ok(a);
  const c = TR.unit(a.rs, 'p2:CN-L');
  assert.equal(TR.unit(a.rs, 'p2:G-L1'), null);
  assert.ok(a.ev.some(e => e.t === 'anchored' && e.cannon === 'p2:CN-L' && e.gunners === 1));
  assert.ok(a.ev.some(e => e.t === 'bounty' && e.kind === 'gunner' && e.side === 'p1'));
  assert.equal(TR.cannonState(a.rs, c), 'anchored');
  assert.equal(TR.crewed(a.rs, c), true);
  ok(a.rs, { kind: 'endTurn' });
  assert.equal(why(a.rs, { kind: 'order', ids: ['p2:CN-L'], to: { x: 80, y: 700 } }), 'anchored');
  assert.equal(TR.canFire(a.rs, 'p2:CN-L'), null, 'an anchored cannon still fires');
  // a standing move order is dropped when the crew falls
  const b = hitWith(rs => { closeGuns(rs); TR.unit(rs, 'p2:CN-L').order = { kind: 'move', to: { x: 80, y: 700 } }; }, 'p1:CN-L', 'p2:G-L2');
  assert.equal(TR.unit(b.rs, 'p2:CN-L').order, null);
  // the second gunner falls: silenced
  const s = hitWith(rs => { closeGuns(rs); rs.units = rs.units.filter(u => u.id !== 'p2:G-L1'); TR.unit(rs, 'p2:CN-L').gunners[0] = null; }, 'p1:CN-L', 'p2:G-L2');
  assert.ok(s.ev.some(e => e.t === 'silenced' && e.cannon === 'p2:CN-L'));
  assert.equal(TR.cannonState(s.rs, 'p2:CN-L'), 'silenced');
  ok(s.rs, { kind: 'endTurn' });
  assert.equal(TR.canFire(s.rs, 'p2:CN-L'), 'crew');
  assert.equal(why(s.rs, { kind: 'fire', cannon: 'p2:CN-L', target: 'p1:CN-L' }), 'crew');
  assert.equal(why(s.rs, { kind: 'order', ids: ['p2:CN-L'], to: { x: 80, y: 700 } }), 'crew');
});

test('the gun itself: HP.cannon hits (shots count) wreck it; its surviving gunners walk on as infantry', () => {
  const one = hitWith(closeGuns, 'p1:CN-L', 'p2:CN-L');
  assert.ok(one);
  assert.equal(TR.unit(one.rs, 'p2:CN-L').hp, X.HP.cannon - 1);
  assert.equal(TR.cannonState(one.rs, 'p2:CN-L'), 'ready', 'a hit on the gun kills no gunner');
  const v = hitWith(rs => { closeGuns(rs); TR.unit(rs, 'p2:CN-L').hp = 1; }, 'p1:CN-L', 'p2:CN-L');
  assert.equal(TR.unit(v.rs, 'p2:CN-L'), null);
  const w = v.ev.find(e => e.t === 'cannonWreck');
  assert.ok(w); assert.equal(w.cannon, 'p2:CN-L'); assert.deepEqual(w.freed, ['p2:G-L1', 'p2:G-L2']);
  w.freed.forEach(id => { const u = TR.unit(v.rs, id); assert.equal(u.type, 'foot'); assert.equal(u.cannon, null); assert.equal(TR.mobile(u), true); });
  assert.ok(v.ev.some(e => e.t === 'bounty' && e.kind === 'cannon' && e.gold === X.BOUNTY.cannon));
  assert.equal(v.rs.stats.p1.cannonsWrecked, 1);
});

test('melee on a gun: the gun takes the hits first, its gunners defend it (and take the overflow)', () => {
  const v = firstSeed(1, 120, s => {
    const rs = fresh(s);
    only(rs, ['p1:H-L', 'p1:H-C', 'p1:H-R', 'p2:CN-L', 'p2:G-L1', 'p2:G-L2']);
    closeGuns(rs);
    put(rs, 'p1:H-L', 80, 540); put(rs, 'p1:H-C', 140, 520); put(rs, 'p1:H-R', 20, 520);
    const pv = TR.preview(rs, 'p1:H-L', 'p2:CN-L');
    assert.deepEqual(pv.joinD.slice().sort(), ['p2:G-L1', 'p2:G-L2']);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:CN-L' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    return f && f.winner === 'att' && f.hitsDef >= 2 ? { rs, ev, f } : null;
  });
  assert.ok(v);
  const cas = v.ev.filter(e => e.t === 'casualty');
  assert.equal(cas[0].id, 'p2:CN-L', 'the gun is hit first');
  assert.ok(v.ev.some(e => e.t === 'cannonWreck'));
  assert.equal(v.f.wrecked, true);
  assert.ok(!v.ev.some(e => e.t === 'cannonTaken'), 'no captures: a gun is wrecked, not taken');
});

test('re-crew: an own foot unit next to a cannon that lost a gunner takes the free place', () => {
  const rs = fresh(6);
  rs.units = rs.units.filter(u => u.id !== 'p1:G-L1');
  const c = TR.unit(rs, 'p1:CN-L'); c.gunners[0] = null;
  put(rs, 'p1:F-L', 80, 140);
  assert.deepEqual(TR.crewable(rs, 'p1:CN-L'), ['p1:F-L']);
  const ev = ok(rs, { kind: 'crew', cannon: 'p1:CN-L', id: 'p1:F-L' });
  const e = ev.find(x => x.t === 'crew');
  assert.equal(e.index, 0);
  const u = TR.unit(rs, 'p1:F-L');
  assert.equal(u.type, 'gunner'); assert.equal(u.cannon, 'p1:CN-L');
  assert.equal(TR.cannonState(rs, c), 'ready');
  assert.deepEqual(TR.gunnerSpot(c, 0), { x: u.x, y: u.y });
});

test('a cart destroyed by fire: its 4 passengers are offloaded as infantry (their faces), its gold drops as a sack', () => {
  const v = hitWith(rs => { put(rs, 'p2:CT-L', 300, 500); TR.unit(rs, 'p2:CT-L').hp = 1; TR.unit(rs, 'p2:CT-L').gold = 4; put(rs, 'p1:CN-L', 300, 300); }, 'p1:CN-L', 'p2:CT-L');
  assert.ok(v);
  assert.equal(TR.unit(v.rs, 'p2:CT-L'), null);
  const w = v.ev.find(e => e.t === 'wreck');
  assert.ok(w && w.sack);
  assert.equal(w.crew.length, X.PASSENGERS);
  const pas = fresh(1).units.find(u => u.id === 'p2:CT-L').passengers;
  w.crew.forEach((id, i) => {
    const u = TR.unit(v.rs, id);
    assert.equal(u.type, 'foot'); assert.equal(u.hp, 1); assert.equal(u.art, pas[i]);
    assert.ok(/^p2:F\d+$/.test(u.id));
  });
  assert.equal(v.rs.sacks[0].gold, 4);
  assert.ok(v.ev.some(e => e.t === 'bounty' && e.kind === 'cart'));
});

test('the Camp loses 1 to a hit; a guard stack loses 1 (and pays the guard bounty)', () => {
  const c = hitWith(rs => { put(rs, 'p1:CN-L', 300, 800); }, 'p1:CN-L', 'camp:p2');
  assert.equal(c.rs.camps.p2.hp, X.HP.camp - 1);
  const g = hitWith(() => {}, 'p1:CN-L', 'gate:w');
  assert.equal(TR.island(g.rs, 'w').guards.p1, 0);
  assert.equal(TR.island(g.rs, 'w').guards.p2, 1);
  assert.equal(g.rs.stats.p1.guardsByCannon, 1);
  assert.ok(g.ev.some(e => e.t === 'bounty' && e.kind === 'guard' && e.gold === X.BOUNTY.guard));
});

test('rolls: the shot roll comes from the dice seed and ply, not from Math.random', () => {
  const a = fresh(9), b = fresh(9);
  const ea = ok(a, { kind: 'fire', cannon: 'p1:CN-L', target: 'gate:w' }).find(e => e.t === 'fire');
  const eb = ok(b, { kind: 'fire', cannon: 'p1:CN-L', target: 'gate:w' }).find(e => e.t === 'fire');
  assert.deepEqual(ea, eb);
});
