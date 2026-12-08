'use strict';
/* V8 «Сокровища» / Treasure — cannons (js/treasure.js): ADDENDUM 20 — the owner's distance curve CANNON.CURVE (≈50 % short of
   the forts, 80 % just past them, falling to ≈30 % and 15–20 % in the middle of the enemy half), out of range past CANNON.range,
   cover −15, cart +10, the clamp, reload (fires every other own turn), move-or-fire; addenda A + B: two gunners per cannon
   (left / right of the barrel, 1 hit each), the three crew states — 2 gunners 'ready' (moves + fires), 1 'anchored' (fires,
   cannot move), 0 'silenced' (neither) — the gun itself a separate target with its own HP (a wreck frees its gunners as
   infantry), re-crewing; a cart destroyed by fire offloads its 4 passengers, a guard stack loses 1, the General loses
   DAMAGE.cannon.general % of his HP. Every hit takes DAMAGE.cannon[type] % of the 100-point HP (ADDENDUM 20). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass, firstSeed } = require('./v8-treasure-helpers.js');

function range(d) {
  const rs = fresh(1);
  only(rs, ['p1:CN-L', 'p1:G-L1', 'p1:G-L2', 'p2:F-CR']);
  put(rs, 'p1:CN-L', 180, 50); put(rs, 'p2:F-CR', 180, 50 + d); // x = 180: clear of every fort
  return TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR');
}
test('the owner curve (ADDENDUM 20): ≈50 % short of the forts, 80 % just past them, ≈30 %, 15–20 % mid enemy half, out of range', () => {
  // the gun stands at y 125, the forts' line is y 500 (d ≈ 375), the middle of the enemy half y 750 (d ≈ 625)
  X.CANNON.CURVE.forEach(([d, pc]) => assert.equal(range(d).p, Math.max(X.CANNON.min, Math.min(X.CANNON.cap, pc)), 'curve point ' + d));
  assert.equal(range(100).p, 50, 'near the gun, before the forts: about half');
  assert.equal(range(300).p, 50);
  assert.equal(range(440).p, 80, 'just beyond the forts: 80');
  assert.equal(range(560).p, 30, 'then it drops to about 30');
  const mid = range(625).p; assert.ok(mid >= 15 && mid <= 20, 'the middle of the enemy half: 15–20 → ' + mid);
  assert.ok(range(700).p < 15, 'deep in the enemy half: a rare hit');
  assert.equal(range(X.CANNON.range).inRange, true);
  assert.equal(range(X.CANNON.range + 20).inRange, false);
  assert.equal(range(410).p, Math.round(66 + (80 - 66) * 30 / 60), 'linear between the points');
});

test('mods: cover −15 (a gate, or a unit inside a fort), clamp 10–90', () => {
  const rs = fresh(2);
  only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-CR']);
  put(rs, 'p1:CN-L', 300, 300);
  put(rs, 'p2:F-CR', 300, 400); // 100 steps away, in the open: base = the curve there (50), no mods
  let so = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR');
  assert.equal(so.cover, false); assert.equal(so.mods, 0); assert.equal(so.p, TR.curveAt(X.CANNON.CURVE, 100));
  const big = TR.island(rs, 'big');
  so = TR.shotOdds(rs, 'p1:CN-L', 'gate:big');
  assert.equal(so.cover, true); assert.equal(so.mods, X.CANNON.cover + (X.CANNON.guard || 0));
  assert.equal(so.p, Math.max(X.CANNON.min, Math.min(X.CANNON.cap, so.base + so.mods)));
  big.owner = 'p2'; put(rs, 'p2:F-CR', big.x, big.y);
  so = TR.shotOdds(rs, 'p1:CN-L', 'p2:F-CR');
  assert.equal(so.cover, true); // a unit standing inside a fort is under cover
});

test('archer ranged strike: weaker and shorter than the cannon, no cover maths, units only', () => {
  const rs = fresh(2);
  only(rs, ['p1:A-L', 'p2:F-CR']);
  put(rs, 'p1:A-L', 300, 300); put(rs, 'p2:F-CR', 300, 300 + 180);
  const a = TR.shotOdds(rs, 'p1:A-L', 'p2:F-CR');
  assert.ok(a.inRange); assert.ok(a.p >= X.ARCHER.min && a.p <= X.ARCHER.cap);
  assert.ok(a.p < 80, 'weaker than the cannon curve'); assert.equal(a.cover, false);
  put(rs, 'p2:F-CR', 300, 300 + X.ARCHER.range + 20);
  assert.equal(TR.shotOdds(rs, 'p1:A-L', 'p2:F-CR').inRange, false, 'shorter range than the cannon');
  // an archer shoots units, never gates or the camp
  assert.equal(TR.canFire(rs, 'p1:A-L'), null);
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:A-L', target: 'gate:big' }), 'target');
});

test('the start: the castles are unguarded, so a cannon targets enemy figures and the forts themselves (not the empty gates)', () => {
  const rs = fresh(3);
  // geometry still computes to the gate, but with no guards the gate is not a fire target
  const w = TR.shotOdds(rs, 'p1:CN-L', 'gate:w');
  assert.ok(w.inRange);
  const ts = TR.fireTargets(rs, 'p1:CN-L').map(t => t.target);
  assert.equal(ts.indexOf('gate:w'), -1, 'an unguarded gate is not a target');
  ts.forEach(t => assert.ok(t.indexOf('p2:') === 0 || t.indexOf('fort:') === 0, 'only enemy figures and forts are fire targets: ' + t));
  assert.ok(ts.indexOf('fort:w') >= 0, 'ADDENDUM 20: a standing fort (not own) can be shot at');
});

test('fire targets: the gun and its gunner are separate targets', () => {
  const rs = fresh(4);
  put(rs, 'p1:CN-L', 80, 400);
  rs.units.filter(u => u.side === 'p2' && (u.cannon === 'p2:CN-L' || u.id === 'p2:CN-L')).forEach(u => { u.y = u.y - 300; });
  const ts = TR.fireTargets(rs, 'p1:CN-L').map(t => t.target);
  ['p2:CN-L', 'p2:G-L'].forEach(t => assert.ok(ts.indexOf(t) >= 0, t));
});

test('reload: a cannon fires every other own turn; a fired cannon cannot move', () => {
  const rs = fresh(4);
  put(rs, 'p2:F-CR', 80, 400); // an enemy footman within the left cannon's range
  ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' });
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
/** p2's left cannon (and its gunner) brought on a clear line (x 180: between the west fort and the castle) close to p1's left
 *  cannon; `hp` sets the gunner's HP (default: one cannon hit from falling) */
function clearGuns(rs, hp) {
  if (TR.unit(rs, 'p1:CN-L')) put(rs, 'p1:CN-L', 180, 300);
  const c = TR.unit(rs, 'p2:CN-L');
  c.x = 180; c.y = 600; c.gunners.forEach((g, i) => { const u = g && TR.unit(rs, g), sp = TR.gunnerSpot(c, i); if (u) { u.x = sp.x; u.y = sp.y; u.hp = hp || TR.dmgPts('cannon', 'gunner'); } });
}
/** p2's left cannon (and its two gunners) brought within close range of p1's left cannon */
function closeGuns(rs) {
  if (TR.unit(rs, 'p1:CN-L')) put(rs, 'p1:CN-L', 80, 300);
  const c = TR.unit(rs, 'p2:CN-L');
  c.y = 600; c.gunners.forEach((g, i) => { const u = TR.unit(rs, g), sp = TR.gunnerSpot(c, i); u.x = sp.x; u.y = sp.y; });
}

test('one gunner per cannon: a wounded gunner falls to a shot → silenced (no anchored middle state)', () => {
  // ADDENDUM 20: a full-HP gunner only loses DAMAGE.cannon.gunner % (50) of his HP to one ball
  const w = hitWith(rs => clearGuns(rs, 100), 'p1:CN-L', 'p2:G-L');
  assert.ok(w);
  assert.equal(TR.unit(w.rs, 'p2:G-L').hp, 100 - TR.dmgPts('cannon', 'gunner'));
  assert.equal(TR.cannonState(w.rs, 'p2:CN-L'), 'ready');
  const s = hitWith(clearGuns, 'p1:CN-L', 'p2:G-L');
  assert.ok(s);
  const c = TR.unit(s.rs, 'p2:CN-L');
  assert.equal(TR.unit(s.rs, 'p2:G-L'), null);
  assert.ok(s.ev.some(e => e.t === 'silenced' && e.cannon === 'p2:CN-L' && e.gunners === 0));
  assert.ok(s.ev.some(e => e.t === 'bounty' && e.kind === 'gunner' && e.side === 'p1'));
  assert.equal(TR.cannonState(s.rs, c), 'silenced');
  assert.equal(TR.crewed(s.rs, c), false);
  // a standing move order is dropped when the gunner falls
  const b = hitWith(rs => { clearGuns(rs); TR.unit(rs, 'p2:CN-L').order = { kind: 'move', to: { x: 180, y: 700 } }; }, 'p1:CN-L', 'p2:G-L');
  assert.equal(TR.unit(b.rs, 'p2:CN-L').order, null);
  ok(s.rs, { kind: 'endTurn' });
  assert.equal(TR.canFire(s.rs, 'p2:CN-L'), 'crew', 'a silenced cannon cannot fire');
  assert.equal(why(s.rs, { kind: 'fire', cannon: 'p2:CN-L', target: 'p1:CN-L' }), 'crew');
});

test('the gun itself: its own HP (DAMAGE.cannon.cannon % a ball) — at 0 it is wrecked; its surviving gunner walks on as infantry', () => {
  const one = hitWith(rs => clearGuns(rs, 100), 'p1:CN-L', 'p2:CN-L');
  assert.ok(one);
  assert.equal(TR.unit(one.rs, 'p2:CN-L').hp, X.HP.cannon - TR.dmgPts('cannon', 'cannon'));
  assert.equal(TR.cannonState(one.rs, 'p2:CN-L'), 'ready', 'a hit on the gun kills no gunner');
  const v = hitWith(rs => { clearGuns(rs, 100); TR.unit(rs, 'p2:CN-L').hp = 1; }, 'p1:CN-L', 'p2:CN-L');
  assert.equal(TR.unit(v.rs, 'p2:CN-L'), null);
  const w = v.ev.find(e => e.t === 'cannonWreck');
  assert.ok(w); assert.equal(w.cannon, 'p2:CN-L'); assert.deepEqual(w.freed, ['p2:G-L']);
  w.freed.forEach(id => { const u = TR.unit(v.rs, id); assert.equal(u.type, 'foot'); assert.equal(u.cannon, null); assert.equal(TR.mobile(u), true); });
  assert.ok(v.ev.some(e => e.t === 'bounty' && e.kind === 'cannon' && e.gold === X.BOUNTY.cannon));
  assert.equal(v.rs.stats.p1.cannonsWrecked, 1);
});

test('melee on a gun: the gun takes the hits first, its gunner defends it (and takes the overflow)', () => {
  const v = firstSeed(1, 120, s => {
    const rs = fresh(s); rs.manual = false; // let several riders mass on the gun for the test
    only(rs, ['p1:H-L', 'p1:H-CL', 'p1:H-R', 'p2:CN-L', 'p2:G-L']);
    closeGuns(rs);
    put(rs, 'p1:H-L', 80, 540); put(rs, 'p1:H-CL', 140, 520); put(rs, 'p1:H-R', 20, 520);
    const pv = TR.preview(rs, 'p1:H-L', 'p2:CN-L');
    assert.deepEqual(pv.joinD.slice().sort(), ['p2:G-L']);
    const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:CN-L' }).concat(ok(rs, { kind: 'endTurn' }));
    const f = ev.find(e => e.t === 'fight');
    return f && f.winner === 'att' && f.hitsDef >= TR.hitsToKill('melee', 'cannon') ? { rs, ev, f } : null;   // enough hits to wreck the gun (DAMAGE.melee.cannon)
  });
  assert.ok(v);
  const cas = v.ev.filter(e => e.t === 'casualty');
  assert.equal(cas[0].id, 'p2:CN-L', 'the gun is hit first');
  assert.ok(v.ev.some(e => e.t === 'cannonWreck'));
  assert.equal(v.f.wrecked, true);
  assert.ok(!v.ev.some(e => e.t === 'cannonTaken'), 'no captures: a gun is wrecked, not taken');
});

test('re-crew: an own foot unit next to a cannon that lost its gunner takes the free place', () => {
  const rs = fresh(6);
  rs.units = rs.units.filter(u => u.id !== 'p1:G-L');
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

test('cavalry > infantry: a rider charging foot in the open adds RIDER_VS_FOOT to its d20 total', () => {
  const rs = fresh(6); rs.manual = false;
  only(rs, ['p1:H-L', 'p2:F-CR']);
  put(rs, 'p1:H-L', 300, 460); put(rs, 'p2:F-CR', 300, 500);
  const pv = TR.preview(rs, 'p1:H-L', 'p2:F-CR');
  assert.equal(pv.riderBonus, X.RIDER_VS_FOOT);
  const ev = ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'p2:F-CR' }).concat(ok(rs, { kind: 'endTurn' }));
  const f = ev.find(e => e.t === 'fight');
  assert.ok(f); assert.equal(f.riderBonus, X.RIDER_VS_FOOT);
  assert.equal(f.totals.att, f.faces[0] + f.bA + X.RIDER_VS_FOOT);
  // no edge vs a non-foot defender
  const rs2 = fresh(6); rs2.manual = false; only(rs2, ['p1:H-L', 'p2:H-CL']);
  put(rs2, 'p1:H-L', 300, 460); put(rs2, 'p2:H-CL', 300, 500);
  assert.equal(TR.preview(rs2, 'p1:H-L', 'p2:H-CL').riderBonus, 0);
});

test('the General (Camp) loses DAMAGE.cannon.general % (a quarter) of his HP to a cannon hit', () => {
  const c = hitWith(rs => { put(rs, 'p1:CN-L', 300, 800); }, 'p1:CN-L', 'camp:p2');
  assert.ok(c);
  assert.equal(X.DAMAGE.cannon.general, 25);
  assert.equal(c.rs.camps.p2.hp, X.HP.camp - TR.dmgPts('cannon', 'general'));
  assert.equal(c.rs.camps.p2.hp, 75);
  assert.ok(c.ev.some(e => e.t === 'campHit' && e.side === 'p2'));
});

test('rolls: the shot roll comes from the dice seed and ply, not from Math.random', () => {
  const a = fresh(9), b = fresh(9);
  put(a, 'p2:F-CR', 80, 400); put(b, 'p2:F-CR', 80, 400);
  const ea = ok(a, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' }).find(e => e.t === 'fire');
  const eb = ok(b, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' }).find(e => e.t === 'fire');
  assert.deepEqual(ea, eb);
});
