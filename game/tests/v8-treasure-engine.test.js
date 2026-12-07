'use strict';
/* V8 «Сокровища» / Treasure — the engine rules (js/treasure.js) after owner fix #1 (+ addenda A, B): one figure = one unit; the
   lineup (back line cannon L, cart, cart, cannon R with two gunners per cannon; front 3 riders + 5 infantry) and its mirror; art
   keys per culture (JP horse riders, IN elephant riders, 4 different passenger faces per cart); turn alternation and ply; every
   reject reason; standing orders, formation offsets, fort detours, settle spacing, ZOC; rout; the Camp win; the limit chain,
   overtime once; walls and drums; the UI queries. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

test('lineup: one figure = one unit — 2 cannons (2 gunners each), 2 carts, 3 riders, 5 infantry a side; p2 mirrored in y', () => {
  const rs = fresh(1);
  for (const s of ['p1', 'p2']) {
    const us = TR.unitsOf(rs, s);
    const by = t => us.filter(u => u.type === t);
    assert.equal(us.length, 16);
    assert.equal(by('cannon').length, 2);
    assert.equal(by('gunner').length, 4);
    assert.equal(by('cart').length, 2);
    assert.equal(by('horse').length, 3);
    assert.equal(by('foot').length, 5);
    by('foot').forEach(u => { assert.equal(u.hp, X.HP.foot); assert.equal(u.hp, 1); assert.equal(TR.men(u), 1); });
    by('horse').forEach(u => { assert.equal(u.hp, X.HP.rider); assert.equal(u.hp, 2); assert.equal(TR.men(u), 1); });
    by('cart').forEach(u => assert.equal(u.hp, 4));
    by('gunner').forEach(u => { assert.equal(u.hp, 1); assert.ok(TR.unit(rs, u.cannon).gunners.indexOf(u.id) >= 0); });
    by('cannon').forEach(c => {
      assert.equal(c.hp, X.HP.cannon);
      assert.equal(c.gunners.length, 2);
      assert.equal(TR.cannonState(rs, c), 'ready');
      const [l, r] = c.gunners.map(id => TR.unit(rs, id));
      assert.ok(l.x < c.x && r.x > c.x, 'gunners stand left and right of the barrel');
      assert.equal(l.y, c.y); assert.equal(r.y, c.y);
    });
    // the back line, left to right: cannon, cart, cart, cannon
    const back = us.filter(u => u.type === 'cannon' || u.type === 'cart').sort((a, b) => a.x - b.x).map(u => u.type);
    assert.deepEqual(back, ['cannon', 'cart', 'cart', 'cannon']);
    // the front line stands ahead of the back line
    const backY = by('cart')[0].y, sgn = s === 'p1' ? 1 : -1;
    by('horse').concat(by('foot')).forEach(u => assert.ok(sgn * (u.y - backY) > 0));
  }
  X.LINEUP.forEach(row => {
    const a = TR.unit(rs, 'p1:' + row.key), b = TR.unit(rs, 'p2:' + row.key);
    assert.equal(a.x, row.x); assert.equal(a.y, row.y);
    assert.equal(b.x, row.x); assert.equal(b.y, X.FIELD.h - row.y);
  });
  assert.equal(rs.camps.p1.hp, X.HP.camp);
  assert.equal(rs.camps.p2.y, X.FIELD.h - X.CAMP.y);
  assert.deepEqual(rs.purse, { p1: X.GOLD.start, p2: X.GOLD.start + (X.GOLD.P2_BONUS || 0) });
  assert.deepEqual(rs.elixir, { p1: X.ELIXIR.start, p2: X.ELIXIR.start + (X.ELIXIR.P2_BONUS || 0) });
  assert.equal(rs.islands.length, 3);
  assert.equal(TR.island(rs, 'big').gold, X.GOLD.big);
  assert.deepEqual(rs.islands.map(i => i.guards.p1), [2, 1, 1], 'guards per gate: big 2+2, small 1+1 (totals 4 / 2 / 2)');
});

test('art keys: every unit names its cutout; JP horse riders, IN elephant riders; a cart lists 4 different passenger faces', () => {
  const fs = require('fs'), path = require('path');
  const rs = fresh(2, { armies: { p1: 'tokugawa', p2: 'maurya' } });
  const exists = k => fs.existsSync(path.join(__dirname, '..', 'assets', 'cut', k + '.webp'));
  rs.units.forEach(u => {
    assert.ok(typeof u.art === 'string' && u.art.length, u.id + ' art');
    if (u.type === 'foot' || u.type === 'horse' || u.type === 'gunner') assert.ok(exists(u.art), u.id + ' → ' + u.art);
  });
  TR.unitsOf(rs, 'p1').filter(u => u.type === 'horse').forEach(u => { assert.ok(/^jp-(rider|cavalry-shingen)$/.test(u.art)); assert.equal(u.mount, 'horse'); });
  TR.unitsOf(rs, 'p2').filter(u => u.type === 'horse').forEach(u => { assert.equal(u.art, 'in-elephant-rider'); assert.equal(u.mount, 'elephant'); });
  rs.units.filter(u => u.type === 'cart').forEach(c => {
    assert.equal(c.passengers.length, X.PASSENGERS);
    assert.equal(new Set(c.passengers).size, 4, 'four different infantry faces');
    c.passengers.forEach(k => assert.ok(exists(k), k));
    assert.ok(c.passengers.every(k => k.slice(0, 2) === (c.side === 'p1' ? 'jp' : 'in')));
  });
  TR.unitsOf(rs, 'p1').filter(u => u.type === 'foot').forEach(u => assert.ok(/^jp-/.test(u.art)));
  TR.unitsOf(rs, 'p2').filter(u => u.type === 'foot').forEach(u => assert.ok(/^in-/.test(u.art)));
  // the pseudo-piece carries them to the UI
  const pp = TR.pseudo(rs, 'p1:CT-L');
  assert.deepEqual(pp.passengers, TR.unit(rs, 'p1:CT-L').passengers);
  assert.equal(TR.pseudo(rs, 'p2:H-C').mount, 'elephant');
  assert.equal(TR.pseudo(rs, 'p1:CN-L').state, 'ready');
  const cn = fresh(3, { armies: { p1: 'china', p2: 'tokugawa' } });
  TR.unitsOf(cn, 'p1').filter(u => u.type === 'horse').forEach(u => assert.equal(u.art, 'china-knight'));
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
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CN-L', target: 'p2:F-C' }), 'target');
  assert.equal(why(rs, { kind: 'attack', id: 'p1:G-L1', target: 'p2:F-C' }), 'target');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 300 }, target: 'gate:big' }), 'target');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'gold');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon', pay: 'elixir' }), 'elixir');
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', pay: 'gems' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'dragon' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'gunner' }), 'input');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p2' }), 'range');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:F-C', target: 'gate:big' }), 'unit');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p1' }), 'target');
  assert.equal(why(rs, { kind: 'crew', cannon: 'p1:CN-L', id: 'p1:F-L' }), 'crew', 'a full crew takes no one');
  // acted / carrying
  TR.unit(rs, 'p1:H-C').acted = true;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:H-C', target: 'gate:big' }), 'acted');
  TR.unit(rs, 'p1:CT-L').gold = 3;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CT-L', target: 'gate:big' }), 'carrying');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CT-L'], to: { x: 300, y: 300 }, target: 'gate:big' }), 'carrying');
  // reload: a cannon fires every other own turn; a fired cannon can't move that round
  ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'gate:w' });
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'gate:w' }), 'reload');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 120 } }), 'fired');
  // anchored / silenced: a cannon that lost a gunner can't move; with none it can't fire either
  rs.units = rs.units.filter(u => u.id !== 'p1:G-R1');
  TR.unit(rs, 'p1:CN-R').gunners[0] = null;
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-R'], to: { x: 520, y: 120 } }), 'anchored');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-R', target: 'gate:e' }), null);
  rs.units = rs.units.filter(u => u.id !== 'p1:G-R2');
  TR.unit(rs, 'p1:CN-R').gunners[1] = null;
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-R', target: 'gate:e' }), 'crew');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-R'], to: { x: 520, y: 120 } }), 'crew');
  // fresh: a unit bought this turn can't move (but stands and defends)
  rs.purse.p1 = 40;
  const ev = ok(rs, { kind: 'buy', unit: 'cart' });
  const nid = ev.find(e => e.t === 'buy').id;
  assert.equal(why(rs, { kind: 'order', ids: [nid], to: { x: 300, y: 300 } }), 'fresh');
  assert.equal(why(rs, { kind: 'attack', id: nid, target: 'gate:big' }), 'fresh');
  // caps
  while (TR.unitsOf(rs, 'p1').filter(u => u.type === 'cannon').length < X.CAPS.cannons) ok(rs, { kind: 'buy', unit: 'cannon' });
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'cannonCap');
  rs.purse.p1 = 99;
  while (!why(rs, { kind: 'buy', unit: 'foot' })) ok(rs, { kind: 'buy', unit: 'foot' });
  assert.equal(why(rs, { kind: 'buy', unit: 'foot' }), 'cap');
  assert.equal(TR.unitsOf(rs, 'p1').filter(TR.mobile).length, X.CAPS.units);
  // over
  ok(rs, { kind: 'surrender' });
  assert.equal(rs.over.reason, 'surrender'); assert.equal(rs.over.winner, 'p2');
  assert.equal(why(rs, { kind: 'endTurn' }), 'over');
  TR.WHYS.forEach(w => assert.equal(typeof w, 'string'));
  ['anchored', 'crew', 'elixir'].forEach(w => assert.ok(TR.WHYS.indexOf(w) >= 0));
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
  ok(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:w' });
  pass(rs);
  const h = TR.unit(rs, 'p1:H-L');
  if (h) assert.ok(!h.order || h.order.target === 'gate:w' || h.order.kind === 'home', 'still on the gate, or (fort won) carrying the gold home');
});

test('formation: a group order keeps the offsets (dest = to + unit − centroid)', () => {
  const rs = fresh(6);
  const ids = ['p1:F-L', 'p1:F-R'];
  const f = TR.formation(rs, ids, { x: 300, y: 300 });
  const a = TR.unit(rs, 'p1:F-L'), b = TR.unit(rs, 'p1:F-R');
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  const pa = f.find(r => r.id === 'p1:F-L').to;
  assert.equal(pa.x, Math.round(300 + a.x - cx));
  assert.equal(pa.y, Math.round(300 + a.y - cy));
  ok(rs, { kind: 'order', ids, to: { x: 300, y: 300 } });
  assert.equal(TR.unit(rs, 'p1:F-L').order.to.x, pa.x);
  // a gunner in a group order stands for its cannon; cannons in a mixed group are ignored
  const g = TR.formation(rs, ['p1:F-C', 'p1:G-L1'], { x: 300, y: 300 });
  assert.deepEqual(g.map(r => r.id), ['p1:F-C']);
});

test('a ready cannon moves with its gunners beside the barrel', () => {
  const rs = fresh(7);
  ok(rs, { kind: 'order', ids: ['p1:G-L1'], to: { x: 80, y: 200 } }); // the gunner stands for its cannon
  const c = TR.unit(rs, 'p1:CN-L');
  assert.equal(c.order.kind, 'move');
  const ev = ok(rs, { kind: 'endTurn' });
  assert.ok(c.y > 85, 'the gun rolled forward');
  assert.ok(ev.some(e => e.t === 'move' && e.with === 'p1:CN-L'));
  c.gunners.forEach((gid, i) => { const g = TR.unit(rs, gid), sp = TR.gunnerSpot(c, i); assert.equal(g.x, sp.x); assert.equal(g.y, sp.y); });
});

test('fort detour: a walk past an island never stops inside a fort the side cannot enter', () => {
  const rs = fresh(7);
  only(rs, ['p1:H-C', 'p2:F-C']);
  put(rs, 'p2:F-C', 30, 950);
  ok(rs, { kind: 'order', ids: ['p1:H-C'], to: { x: 300, y: 640 } });
  const path = TR.pathOf(rs, 'p1:H-C', { x: 300, y: 640 });
  assert.ok(path.length >= 3, 'a detour waypoint');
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

test('settle: two units sent to one spot never stack (at least SPACING × SETTLE_MIN apart)', () => {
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
  assert.ok(ev.find(e => e.t === 'zoc'), 'zoc');
  const u = TR.unit(rs, 'p1:F-C');
  assert.ok(Math.hypot(u.x - 300, u.y - 420) <= X.ZOC + 1);
  assert.equal(TR.engaged(rs, 'p1:F-C'), true);
});

test('rout: a side with no mobile unit and neither gold nor elixir for a footman loses at its turn start', () => {
  const rs = fresh(10);
  rs.units = rs.units.filter(u => u.side === 'p1' || !TR.mobile(u));
  rs.purse.p2 = 0; rs.elixir.p2 = -X.ELIXIR.per;
  ok(rs, { kind: 'endTurn' });
  assert.ok(rs.over);
  assert.equal(rs.over.reason, 'rout'); assert.equal(rs.over.winner, 'p1');
  // elixir enough for a footman saves the side
  const r2 = fresh(10);
  r2.units = r2.units.filter(u => u.side === 'p1' || !TR.mobile(u));
  r2.purse.p2 = 0; r2.elixir.p2 = X.PRICE_ELIXIR.foot;
  ok(r2, { kind: 'endTurn' });
  assert.equal(r2.over, null);
});

test('Camp win: the last Camp HP falls to a cannon shot → over (camp)', () => {
  let done = null;
  for (let s = 1; s < 60 && !done; s++) {
    const rs = fresh(s);
    rs.camps.p2.hp = 1;
    put(rs, 'p1:CN-L', 300, 800);
    rs.round = 3;
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p2' });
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
  rs.units = rs.units.filter(u => !TR.mobile(u) || u.type === 'foot');
  return rs;
}
test('limit chain: Camp HP, then the castle, then banked gold, then army value, else a draw', () => {
  let rs = atLimit(11); rs.camps.p1.hp = 1;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitCamp'); assert.equal(rs.over.winner, 'p2');
  rs = atLimit(12); TR.island(rs, 'big').owner = 'p1';
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitCastle'); assert.equal(rs.over.winner, 'p1');
  rs = atLimit(13); rs.banked.p2 = 5;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limitGold'); assert.equal(rs.over.winner, 'p2');
  rs = atLimit(14); rs.units = rs.units.filter(u => u.id !== 'p1:F-L');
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
  rs.units = rs.units.filter(u => !TR.mobile(u));
  rs.purse.p1 = rs.purse.p2 = 5;
  const seen = {};
  while (!rs.over && rs.round <= X.TURNS.limit) ok(rs, { kind: 'endTurn' }).forEach(e => { if (e.t === 'walls' || e.t === 'drums') seen[e.t] = e.round; });
  assert.equal(seen.walls, X.TURNS.sudden);
  assert.equal(seen.drums, X.TURNS.limit - 2);
});

test('queries: shop (both currencies), targetsFor, pseudo, shim, result, value, unitsOf', () => {
  const rs = fresh(18);
  const shop = TR.shop(rs, 'p1');
  assert.deepEqual(shop.map(r => r.unit).sort(), ['cannon', 'cart', 'foot', 'horse']);
  shop.forEach(r => { assert.equal(r.price, X.PRICE[r.unit]); assert.equal(r.priceElixir, X.PRICE_ELIXIR[r.unit]); });
  assert.equal(shop.find(r => r.unit === 'foot').why, null);
  assert.equal(shop.find(r => r.unit === 'cannon').why, 'gold');
  assert.equal(shop.find(r => r.unit === 'cannon').whyElixir, 'elixir');
  const ts = TR.targetsFor(rs, 'p1:H-C');
  assert.ok(ts.some(t => t.target === 'gate:big'));
  assert.ok(ts.some(t => t.target === 'camp:p2' && t.reachable === false));
  assert.equal(TR.pseudo(rs, 'p1:K').general, true);
  assert.equal(TR.pseudo(rs, 'gate:big:p1').guards, 2);
  assert.equal(TR.shim(rs).board.length, 34);
  assert.equal(TR.result(rs), null);
  assert.equal(TR.value(rs, 'p1'), TR.value(rs, 'p2'));
  assert.deepEqual(TR.CANNON_STATES, ['ready', 'anchored', 'silenced']);
});
