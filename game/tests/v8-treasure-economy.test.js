'use strict';
/* V8 «Сокровища» / Treasure — the gold loop and buying (js/treasure.js): a unit inside an owned fort loads up to its capacity
   and heads home; carriers unload in the home band (purse and banked); a cart loops back to a fort that still has gold;
   carrying units can't attack; a killed carrier drops a sack that the other side can pick up; buys cost the price, spawn
   fresh at home and top up home squads; the shop. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

test('capacity: foot 1 a man, riders 2 a man, a cart 6', () => {
  const rs = fresh(1);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:F-L')), 4 * X.CARRY.foot);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:H-L')), 3 * X.CARRY.rider);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:CT-L')), X.CARRY.cart);
});

test('load → home → unload → loop: the full gold loop of a cart', () => {
  const rs = fresh(2);
  only(rs, ['p1:CT-L', 'p2:CN-C']);
  const isl = TR.island(rs, 'w'); isl.owner = 'p1';
  put(rs, 'p1:CT-L', isl.x, isl.y);
  let ev = ok(rs, { kind: 'endTurn' });
  const ld = ev.find(e => e.t === 'load');
  assert.ok(ld); assert.equal(ld.gold, X.CARRY.cart); assert.equal(isl.gold, X.GOLD.small - X.CARRY.cart);
  const c = TR.unit(rs, 'p1:CT-L');
  assert.equal(c.order.kind, 'home'); assert.equal(c.order.from, 'w');
  assert.equal(TR.carrying(c), true);
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CT-L', target: 'gate:big', side: 'p1' }), 'turn');
  ok(rs, { kind: 'endTurn' });
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CT-L', target: 'gate:big' }), 'carrying');
  let unloaded = null;
  for (let i = 0; i < 8 && !unloaded; i++) { ev = pass(rs); unloaded = ev.find(e => e.t === 'unload'); }
  assert.ok(unloaded, 'unloaded at home');
  assert.equal(rs.banked.p1, X.CARRY.cart);
  assert.equal(rs.purse.p1, X.GOLD.start + X.CARRY.cart);
  assert.equal(rs.stats.p1.firstGoldRound != null, true);
  assert.equal(c.order && c.order.kind, 'loop', 'the cart loops back to the fort that still has gold');
});

test('a killed carrier drops a sack; the other side picks it up', () => {
  // kill it with a p2 cannon shot (find a seed where it hits)
  let done = null;
  for (let s = 1; s < 60 && !done; s++) {
    const r = fresh(s);
    only(r, ['p1:F-L', 'p2:F-R', 'p2:CN-C']);
    put(r, 'p1:F-L', 180, 500); TR.unit(r, 'p1:F-L').gold = 2; TR.unit(r, 'p1:F-L').hp = 1;
    put(r, 'p2:CN-C', 180, 700); put(r, 'p2:F-R', 180, 620);
    ok(r, { kind: 'endTurn' });
    const ev = ok(r, { kind: 'fire', cannon: 'p2:CN-C', target: 'p1:F-L' });
    if (ev.find(e => e.t === 'drop')) done = r;
  }
  assert.ok(done);
  assert.equal(done.sacks.length, 1); assert.equal(done.sacks[0].gold, 2);
  ok(done, { kind: 'order', ids: ['p2:F-R'], to: { x: 180, y: 500 } });
  const ev = ok(done, { kind: 'endTurn' });
  const pk = ev.find(e => e.t === 'pickup');
  assert.ok(pk, 'picked up');
  assert.equal(done.sacks.length, 0);
  assert.equal(TR.unit(done, 'p2:F-R').gold, 2);
});

test('buying: price paid, fresh at home, a new id and slot, events', () => {
  const rs = fresh(4);
  rs.purse.p1 = 20;
  const ev = ok(rs, { kind: 'buy', unit: 'horse' });
  const b = ev.find(e => e.t === 'buy');
  assert.equal(b.cost, X.PRICE.horse);
  assert.equal(rs.purse.p1, 20 - X.PRICE.horse);
  const u = TR.unit(rs, b.id);
  if (!b.topUp) {
    assert.ok(/^p1:H\d+$/.test(u.id));
    assert.equal(u.spawnRound, rs.round);
    assert.ok(TR.inBand('p1', u));
    assert.equal(TR.fresh(rs, u), true);
  }
  const ev2 = ok(rs, { kind: 'buy', unit: 'cart' });
  const c = TR.unit(rs, ev2.find(e => e.t === 'buy').id);
  assert.ok(/^p1:CT\d+$/.test(c.id)); assert.equal(c.hp, X.CAPS.crew);
  assert.equal(rs.stats.p1.buys.cart, 1);
  assert.equal(rs.stats.p1.spent, X.PRICE.horse + X.PRICE.cart);
  assert.equal(rs.stats.p1.firstLootBuyRound, 1, 'spent more than the start purse');
});

test('prices: within the tunable ranges of the contract', () => {
  assert.equal(X.PRICE.foot, 1);
  assert.ok(X.PRICE.horse >= 2 && X.PRICE.horse <= 3);
  assert.ok(X.PRICE.cart >= 6 && X.PRICE.cart <= 8);
  assert.ok(X.PRICE.cannon >= 8 && X.PRICE.cannon <= 10);
  assert.ok(X.GOLD.start >= 2 && X.GOLD.start <= 4);
  assert.ok(X.GOLD.big >= 12 && X.GOLD.big <= 16 && X.GOLD.small >= 6 && X.GOLD.small <= 10);
  assert.ok(X.GOLD.P2_BONUS >= 0 && X.GOLD.P2_BONUS <= 2);
  assert.ok(X.HP.camp >= 5 && X.HP.camp <= 8);
  assert.ok(X.TURNS.limit >= 16 && X.TURNS.limit <= 20 && X.TURNS.sudden >= 12 && X.TURNS.sudden <= 15);
  assert.ok(X.MOVE.cart >= 140 && X.MOVE.cart <= 170 && X.MOVE.horse >= 100 && X.MOVE.horse <= 120 && X.MOVE.foot >= 60 && X.MOVE.foot <= 80);
});
