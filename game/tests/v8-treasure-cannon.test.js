'use strict';
/* V8 «Сокровища» / Treasure — cannons (js/treasure.js): p at d = 333 / 500 / 666 = 80 / 60 / 40, cap 80 under 333, out of range,
   cover −15, cart +10, the clamp, reload (fires every other own turn), move-or-fire, captured-this-turn can't fire, a cart wrecks
   after 4 hull hits (crew → foot squad, gold → sack), a cannon dies at 2 hits, the Camp −1, a guard stack −1. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

function range(d) {
  const rs = fresh(1);
  only(rs, ['p1:CN-C', 'p2:F-C']);
  put(rs, 'p1:CN-C', 180, 50); put(rs, 'p2:F-C', 180, 50 + d); // x = 180: clear of every fort
  return TR.shotOdds(rs, 'p1:CN-C', 'p2:F-C');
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
  only(rs, ['p1:CN-C', 'p2:CT-L', 'p2:F-C']);
  put(rs, 'p1:CN-C', 300, 300);
  put(rs, 'p2:CT-L', 300, 400);
  let so = TR.shotOdds(rs, 'p1:CN-C', 'p2:CT-L');
  assert.equal(so.cart, true); assert.equal(so.p, X.CANNON.cap); // 80 + 10 = 90 → cap 90
  put(rs, 'p2:CT-L', 300, 300 + 500);
  so = TR.shotOdds(rs, 'p1:CN-C', 'p2:CT-L');
  assert.equal(so.p, 70);
  const big = TR.island(rs, 'big');
  so = TR.shotOdds(rs, 'p1:CN-C', 'gate:big');
  assert.equal(so.cover, true); assert.equal(so.mods, X.CANNON.cover);
  assert.equal(so.p, Math.max(X.CANNON.min, Math.min(X.CANNON.cap, so.base - 15)));
  // a unit inside a fort has cover
  big.owner = 'p2'; put(rs, 'p2:F-C', big.x, big.y);
  so = TR.shotOdds(rs, 'p1:CN-C', 'p2:F-C');
  assert.equal(so.cover, true);
});

test('the start: CN-C reaches the big gate (65 %), CN-L the west gate, nothing reaches the enemy line', () => {
  const rs = fresh(3);
  assert.equal(TR.shotOdds(rs, 'p1:CN-C', 'gate:big').p, 65);
  const w = TR.shotOdds(rs, 'p1:CN-L', 'gate:w');
  assert.ok(w.inRange); assert.equal(w.p, 62);
  const ts = TR.fireTargets(rs, 'p1:CN-C').map(t => t.target);
  assert.ok(ts.indexOf('gate:big') >= 0);
  assert.ok(!ts.some(t => t.indexOf('p2:') === 0));
});

test('reload: a cannon fires every other own turn; a fired cannon cannot move; captured this turn cannot fire', () => {
  const rs = fresh(4);
  ok(rs, { kind: 'fire', cannon: 'p1:CN-C', target: 'gate:big' });
  assert.equal(TR.canFire(rs, 'p1:CN-C'), 'reload');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-C'], to: { x: 300, y: 150 } }), 'fired');
  pass(rs);
  assert.equal(TR.canFire(rs, 'p1:CN-C'), 'reload');
  pass(rs);
  assert.equal(TR.canFire(rs, 'p1:CN-C'), null);
  TR.unit(rs, 'p1:CN-L').capturedRound = rs.round;
  assert.equal(TR.canFire(rs, 'p1:CN-L'), 'reload');
});

function hitWith(setup, target, tries) {
  for (let s = 1; s < (tries || 80); s++) {
    const rs = fresh(s);
    setup(rs);
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-C', target });
    const f = ev.find(e => e.t === 'fire');
    if (f.hit) return { rs, ev };
  }
  return null;
}
test('a cart wrecks after its 4th hull hit: the crew walk on as a foot squad, its gold drops as a sack', () => {
  const v = hitWith(rs => { put(rs, 'p2:CT-L', 300, 400); TR.unit(rs, 'p2:CT-L').hull = 1; TR.unit(rs, 'p2:CT-L').gold = 4; put(rs, 'p1:CN-C', 300, 300); }, 'p2:CT-L');
  assert.ok(v);
  assert.equal(TR.unit(v.rs, 'p2:CT-L'), null);
  const w = v.ev.find(e => e.t === 'wreck');
  assert.ok(w && w.crewId && w.sack);
  const crew = TR.unit(v.rs, w.crewId);
  assert.equal(crew.type, 'foot'); assert.equal(crew.hp, 4);
  assert.ok(/^p2:F\d+$/.test(crew.id));
  assert.equal(v.rs.sacks[0].gold, 4);
});

test('a cannon dies at its 2nd hit; the Camp loses 1; a guard stack loses 1', () => {
  const v = hitWith(rs => { put(rs, 'p2:CN-C', 300, 400); TR.unit(rs, 'p2:CN-C').hp = 1; put(rs, 'p1:CN-C', 300, 300); }, 'p2:CN-C');
  assert.ok(v); assert.equal(TR.unit(v.rs, 'p2:CN-C'), null);
  const c = hitWith(rs => { put(rs, 'p1:CN-C', 300, 800); }, 'camp:p2');
  assert.equal(c.rs.camps.p2.hp, X.HP.camp - 1);
  const g = hitWith(() => {}, 'gate:big');
  assert.equal(TR.island(g.rs, 'big').guards.p1, 3);
  assert.equal(TR.island(g.rs, 'big').guards.p2, 4);
  assert.equal(g.rs.stats.p1.guardsByCannon, 1);
});

test('rolls: the shot roll comes from the dice seed and ply, not from Math.random', () => {
  const a = fresh(9), b = fresh(9);
  const ea = ok(a, { kind: 'fire', cannon: 'p1:CN-C', target: 'gate:big' }).find(e => e.t === 'fire');
  const eb = ok(b, { kind: 'fire', cannon: 'p1:CN-C', target: 'gate:big' }).find(e => e.t === 'fire');
  assert.deepEqual(ea, eb);
});
