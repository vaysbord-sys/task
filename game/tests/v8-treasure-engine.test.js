'use strict';
/* V8 «Сокровища» / Treasure — the engine rules (js/treasure.js): lineup and mirror, turn alternation and ply, every reject reason,
   standing orders, formation offsets, fort detours (never ends inside a fort it can't enter), settle spacing, fresh units,
   rout, the Camp win, the limit chain (each reason), overtime once, surrender. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

test('lineup: 11 units a side, 8 riders (16 hp), 12 foot, 2 carts of 4 crew, 3 cannons; p2 mirrored in y', () => {
  const rs = fresh(1);
  for (const s of ['p1', 'p2']) {
    const us = TR.unitsOf(rs, s);
    assert.equal(us.length, 11);
    const riders = us.filter(u => u.type === 'horse');
    assert.equal(riders.reduce((n, u) => n + TR.men(u), 0), 8);
    assert.equal(riders.reduce((n, u) => n + u.hp, 0), 16);
    assert.equal(us.filter(u => u.type === 'foot').reduce((n, u) => n + u.hp, 0), 12);
    const carts = us.filter(u => u.type === 'cart');
    assert.equal(carts.length, 2);
    carts.forEach(c => { assert.equal(c.hp, 4); assert.equal(c.hull, X.HP.hull); });
    assert.equal(us.filter(u => u.type === 'cannon').length, 3);
  }
  X.LINEUP.forEach(row => {
    const a = TR.unit(rs, 'p1:' + row.key), b = TR.unit(rs, 'p2:' + row.key);
    assert.equal(a.x, row.x); assert.equal(a.y, row.y);
    assert.equal(b.x, row.x); assert.equal(b.y, X.FIELD.h - row.y);
  });
  assert.equal(rs.camps.p1.hp, X.HP.camp);
  assert.equal(rs.camps.p2.y, X.FIELD.h - X.CAMP.y);
  assert.deepEqual(rs.purse, { p1: X.GOLD.start, p2: X.GOLD.start + (X.GOLD.P2_BONUS || 0) });
  assert.equal(rs.islands.length, 3);
  assert.equal(TR.island(rs, 'big').gold, X.GOLD.big);
});

test('alternation: p1 then p2 each round; ply = (round − 1) · 2 + (p2 ? 1 : 0)', () => {
  const rs = fresh(2);
  assert.equal(rs.side, 'p1'); assert.equal(rs.ply, 0); assert.equal(rs.round, 1);
  ok(rs, { kind: 'endTurn' });
  assert.equal(rs.side, 'p2'); assert.equal(rs.ply, 1); assert.equal(rs.round, 1);
  ok(rs, { kind: 'endTurn' });
  assert.equal(rs.side, 'p1'); assert.equal(rs.ply, 2); assert.equal(rs.round, 2);
  assert.equal(why(rs, { kind: 'endTurn', side: 'p2' }), 'turn');
});

test('rejects: every why the engine can give', () => {
  const rs = fresh(3);
  assert.equal(why(rs, null), 'input');
  assert.equal(why(rs, { kind: 'dance' }), 'input');
  assert.equal(why(rs, { kind: 'order', ids: ['p2:F-C'], to: { x: 300, y: 500 }, side: 'p2' }), 'turn');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:nope'], to: { x: 300, y: 500 } }), 'unit');
  assert.equal(why(rs, { kind: 'order', ids: ['p2:F-C'], to: { x: 300, y: 500 } }), 'unit');
  assert.equal(why(rs, { kind: 'order', ids: [], to: { x: 300, y: 500 } }), 'unit');
  assert.equal(why(rs, { kind: 'attack', id: 'p1:F-C', target: 'p1:F-L' }), 'target');
  assert.equal(why(rs, { kind: 'attack', id: 'p1:F-C', target: 'camp:p1' }), 'target');
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CN-C', target: 'p2:F-C' }), 'target');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-C'], to: { x: 300, y: 300 }, target: 'gate:big' }), 'target');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'gold');
  assert.equal(why(rs, { kind: 'buy', unit: 'dragon' }), 'input');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-C', target: 'camp:p2' }), 'range');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:F-C', target: 'gate:big' }), 'unit');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-C', target: 'camp:p1' }), 'target');
  // acted / carrying
  TR.unit(rs, 'p1:H-C').acted = true;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:H-C', target: 'gate:big' }), 'acted');
  TR.unit(rs, 'p1:CT-L').gold = 3;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CT-L', target: 'gate:big' }), 'carrying');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CT-L'], to: { x: 300, y: 300 }, target: 'gate:big' }), 'carrying');
  // reload: a cannon fires every other own turn
  ok(rs, { kind: 'fire', cannon: 'p1:CN-C', target: 'gate:big' });
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-C', target: 'gate:big' }), 'reload');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-C'], to: { x: 300, y: 120 } }), 'fired');
  // fresh: a unit bought this turn can't move (but stands and defends)
  rs.purse.p1 = 40;
  const ev = ok(rs, { kind: 'buy', unit: 'cart' });
  const nid = ev.find(e => e.t === 'buy').id;
  assert.equal(why(rs, { kind: 'order', ids: [nid], to: { x: 300, y: 300 } }), 'fresh');
  assert.equal(why(rs, { kind: 'attack', id: nid, target: 'gate:big' }), 'fresh');
  // caps
  ok(rs, { kind: 'buy', unit: 'cannon' });
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'cannonCap');
  // over
  ok(rs, { kind: 'surrender' });
  assert.equal(rs.over.reason, 'surrender'); assert.equal(rs.over.winner, 'p2');
  assert.equal(why(rs, { kind: 'endTurn' }), 'over');
  TR.WHYS.forEach(w => assert.equal(typeof w, 'string'));
});

test('buy: squad cap → full; a foot buy tops up a home squad first', () => {
  const rs = fresh(4);
  rs.purse.p1 = 50;
  const f = put(rs, 'p1:F-L', 190, 100); f.hp = 3; // in the home band
  const ev = ok(rs, { kind: 'buy', unit: 'foot', wing: 'L' });
  const b = ev.find(e => e.t === 'buy');
  assert.equal(b.topUp, true); assert.equal(b.id, 'p1:F-L'); assert.equal(f.hp, 4);
  // fill squads up to the cap with carts (carts never top up)
  while (!why(rs, { kind: 'buy', unit: 'cart' })) ok(rs, { kind: 'buy', unit: 'cart' });
  assert.equal(why(rs, { kind: 'buy', unit: 'cart' }), rs.purse.p1 < X.PRICE.cart ? 'gold' : 'cap');
  rs.purse.p1 = 50;
  TR.unitsOf(rs, 'p1').forEach(u => { if (u.type === 'foot') u.hp = X.CAPS.foot; });
  assert.equal(why(rs, { kind: 'buy', unit: 'foot' }), 'full');
});

test('standing orders persist across turns; a move order clears on arrival', () => {
  const rs = fresh(5);
  ok(rs, { kind: 'order', ids: ['p1:F-C'], to: { x: 300, y: 330 } });
  const u = TR.unit(rs, 'p1:F-C');
  assert.equal(u.order.kind, 'move');
  pass(rs);
  assert.ok(u.y > 240, 'moved');
  for (let i = 0; i < 4 && u.order; i++) pass(rs);
  assert.equal(u.order, null);
  assert.ok(Math.abs(u.x - 300) <= 12 && Math.abs(u.y - 330) <= 12 + X.SPACING, 'arrived near the spot');
  // a gate attack is standing until it fights
  ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:w' });
  pass(rs);
  const h = TR.unit(rs, 'p1:H-L');
  if (h) assert.ok(!h.order || h.order.target === 'gate:w');
});

test('formation: a group order keeps the offsets (dest = to + unit − centroid)', () => {
  const rs = fresh(6);
  const ids = ['p1:F-L', 'p1:F-R'];
  const f = TR.formation(rs, ids, { x: 300, y: 300 });
  const a = TR.unit(rs, 'p1:F-L'), b = TR.unit(rs, 'p1:F-R');
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  const fa = f.find ? f.find(r => r.id === 'p1:F-L') : f['p1:F-L'];
  const pa = fa.to || fa;
  assert.equal(pa.x, Math.round(300 + a.x - cx));
  assert.equal(pa.y, Math.round(300 + a.y - cy));
  ok(rs, { kind: 'order', ids, to: { x: 300, y: 300 } });
  assert.equal(TR.unit(rs, 'p1:F-L').order.to.x, pa.x);
});

test('fort detour: a walk past an island never stops inside a fort the side cannot enter', () => {
  const rs = fresh(7);
  only(rs, ['p1:H-C', 'p2:F-C']);
  put(rs, 'p2:F-C', 30, 950);
  ok(rs, { kind: 'order', ids: ['p1:H-C'], to: { x: 300, y: 640 } });
  const path = TR.pathOf(rs, 'p1:H-C', { x: 300, y: 640 });
  assert.ok(path.length >= 2, 'a detour waypoint');
  const big = TR.island(rs, 'big');
  for (let i = 0; i < 8; i++) {
    pass(rs);
    const u = TR.unit(rs, 'p1:H-C');
    const isl = TR.islandAt(rs, u);
    assert.ok(!isl || isl.owner === 'p1', 'never inside an enemy / npc fort at ' + u.x + ',' + u.y);
    assert.ok(Math.hypot(u.x - big.x, u.y - big.y) >= big.r - 1);
  }
  assert.ok(TR.unit(rs, 'p1:H-C').y > 560, 'got past the island');
});

test('settle: two squads sent to one spot never stack (at least SPACING × SETTLE_MIN apart)', () => {
  const rs = fresh(8);
  only(rs, ['p1:F-L', 'p1:F-R', 'p2:F-C']);
  put(rs, 'p2:F-C', 30, 950);
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 300, y: 300 } });
  ok(rs, { kind: 'order', ids: ['p1:F-R'], to: { x: 300, y: 300 } });
  for (let i = 0; i < 4; i++) pass(rs);
  const a = TR.unit(rs, 'p1:F-L'), b = TR.unit(rs, 'p1:F-R');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= X.SPACING * X.SETTLE_MIN - 1, 'spaced: ' + JSON.stringify([a.x, a.y, b.x, b.y]));
});

test('ZOC: entering contact with an enemy stops the walk (zoc event); starting in contact does not', () => {
  const rs = fresh(9);
  only(rs, ['p1:F-C', 'p2:F-C']);
  put(rs, 'p1:F-C', 300, 300);
  put(rs, 'p2:F-C', 300, 420);
  ok(rs, { kind: 'order', ids: ['p1:F-C'], to: { x: 300, y: 700 } });
  const ev = ok(rs, { kind: 'endTurn' });
  const z = ev.find(e => e.t === 'zoc');
  assert.ok(z, 'zoc');
  const u = TR.unit(rs, 'p1:F-C');
  assert.ok(Math.hypot(u.x - 300, u.y - 420) <= X.CONTACT + 1);
  assert.equal(TR.engaged(rs, 'p1:F-C'), true);
});

test('rout: a side with no mobile unit and no gold for a footman loses at its turn start', () => {
  const rs = fresh(10);
  rs.units = rs.units.filter(u => u.side === 'p1' || u.type === 'cannon');
  rs.purse.p2 = 0;
  ok(rs, { kind: 'endTurn' });
  assert.ok(rs.over);
  assert.equal(rs.over.reason, 'rout'); assert.equal(rs.over.winner, 'p1');
});

test('Camp win: the last Camp HP falls to a cannon shot → over (camp)', () => {
  let done = null;
  for (let s = 1; s < 60 && !done; s++) {
    const rs = fresh(s);
    rs.camps.p2.hp = 1;
    put(rs, 'p1:CN-C', 300, 800);
    rs.round = 3;
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-C', target: 'camp:p2' });
    const f = ev.find(e => e.t === 'fire');
    assert.equal(f.p, 80);
    if (f.hit) done = rs;
  }
  assert.ok(done);
  assert.equal(done.over.reason, 'camp'); assert.equal(done.over.winner, 'p1');
  assert.equal(done.camps.p2.hp, 0);
});

function atLimit(seed) {
  const rs = fresh(seed);
  rs.round = X.TURNS.limit; rs.side = 'p2'; rs.ply = (rs.round - 1) * 2 + 1;
  rs.units = rs.units.filter(u => u.type === 'cannon' || u.type === 'foot');
  return rs;
}
test('limit chain: Camp HP, then the castle, then banked gold, then army value, else a draw', () => {
  let rs = atLimit(11); rs.camps.p1.hp = 2;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitCamp'); assert.equal(rs.over.winner, 'p2');
  rs = atLimit(12); TR.island(rs, 'big').owner = 'p1';
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitCastle'); assert.equal(rs.over.winner, 'p1');
  rs = atLimit(13); rs.banked.p2 = 5;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitGold'); assert.equal(rs.over.winner, 'p2');
  rs = atLimit(14); TR.unit(rs, 'p1:F-L').hp = 1;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitValue'); assert.equal(rs.over.winner, 'p2');
  rs = atLimit(15);
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'draw'); assert.equal(rs.over.winner, null);
  TR.REASONS.forEach(r => assert.equal(typeof r, 'string'));
});

test('overtime: a castle change on the last p2 turn grants exactly one extra round', () => {
  const rs = atLimit(16);
  rs.castleChangedAt = rs.ply;
  const ev = ok(rs, { kind: 'endTurn' });
  assert.equal(rs.over, null);
  assert.ok(ev.some(e => e.t === 'overtime'));
  assert.equal(rs.round, X.TURNS.limit + 1); assert.equal(rs.side, 'p1');
  ok(rs, { kind: 'endTurn' });
  rs.castleChangedAt = rs.ply;
  ok(rs, { kind: 'endTurn' });
  assert.ok(rs.over, 'no second overtime');
});

test('walls and drums: sudden death at TURNS.sudden, drums at LIMIT − 2', () => {
  const rs = fresh(17);
  rs.units = rs.units.filter(u => u.type === 'cannon');
  const seen = {};
  while (!rs.over && rs.round <= X.TURNS.limit) ok(rs, { kind: 'endTurn' }).forEach(e => { if (e.t === 'walls' || e.t === 'drums') seen[e.t] = e.round; });
  assert.equal(seen.walls, X.TURNS.sudden);
  assert.equal(seen.drums, X.TURNS.limit - 2);
});

test('queries: shop, targetsFor, pseudo, shim, result, value, unitsOf', () => {
  const rs = fresh(18);
  const shop = TR.shop(rs, 'p1');
  assert.deepEqual(shop.map(r => r.unit).sort(), ['cannon', 'cart', 'foot', 'horse']);
  assert.equal(shop.find(r => r.unit === 'foot').why, null);
  assert.equal(shop.find(r => r.unit === 'cannon').why, 'gold');
  const ts = TR.targetsFor(rs, 'p1:H-C');
  assert.ok(ts.some(t => t.target === 'gate:big'));
  assert.ok(ts.some(t => t.target === 'camp:p2' && t.reachable === false));
  assert.equal(TR.pseudo(rs, 'p1:K').general, true);
  assert.equal(TR.pseudo(rs, 'gate:big:p1').guards, 4);
  assert.equal(TR.shim(rs).board.length, 24);
  assert.equal(TR.result(rs), null);
  assert.equal(TR.value(rs, 'p1'), TR.value(rs, 'p2'));
});
