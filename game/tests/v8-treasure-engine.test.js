'use strict';
/* V8 «Сокровища» / Treasure — the engine rules (js/treasure.js) after owner fix #1 (+ addenda A, B): one figure = one unit; the
   lineup (back line cannon L, cart, cart, cannon R with two gunners per cannon; front 3 riders + 5 infantry) and its mirror; art
   keys per culture (JP horse riders, IN elephant riders, 4 different passenger faces per cart); turn alternation and ply; every
   reject reason; standing orders, formation offsets, fort detours, settle spacing, ZOC; rout; the Camp win; the limit chain,
   overtime once; walls and drums; the UI queries. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

test('lineup (design21 V2 «Пика и картечь», owner V10 set6): one figure = one unit — 2 cannons (1 gunner each), 4 archers, 3 riders, 5 infantry, 1 warrior monk (shield), START.grenadier (2) grenadiers a side; p2 mirrored', () => {
  const rs = fresh(1);
  for (const s of ['p1', 'p2']) {
    const us = TR.unitsOf(rs, s);
    const by = t => us.filter(u => u.type === t);
    assert.equal(X.START.grenadier, 2);
    assert.equal(us.length, 17 + X.START.grenadier);
    assert.equal(by('cannon').length, 2);
    assert.equal(by('gunner').length, 2);
    assert.equal(by('cart').length, 0, 'no carts');
    assert.equal(by('archer').length, 4);              // owner V10 set6: «4 лучника»
    assert.equal(by('horse').length, 3);
    assert.equal(by('foot').length, 5);
    assert.equal(by('shield').length, 1);              // owner V10 set6: the warrior monk («боевой монах»)
    assert.equal(by('grenadier').length, X.START.grenadier);
    assert.equal(us.filter(TR.mobile).length, 13 + X.START.grenadier);
    assert.equal(X.CAPS.units - us.filter(TR.mobile).length, 3, 'room under the unit cap for 3 reinforcements');
    us.forEach(u => assert.equal(u.placed, undefined, 'a normal start has no placed flag'));
    // ADDENDUM 20: every figure has 100 HP points; the weapon decides the share a hit takes (X.DAMAGE)
    by('foot').forEach(u => { assert.equal(u.hp, X.HP.foot); assert.equal(u.hp, 100); assert.equal(TR.men(u), 1); });
    by('archer').forEach(u => { assert.equal(u.hp, X.HP.archer); assert.equal(u.hp, 100); assert.equal(TR.men(u), 1); });
    by('horse').forEach(u => { assert.equal(u.hp, X.HP.rider); assert.equal(u.hp, 100); assert.equal(TR.men(u), 1); });
    by('grenadier').forEach(u => { assert.equal(u.hp, X.HP.grenadier); assert.equal(u.hp, 100); assert.equal(TR.men(u), 1); });
    by('gunner').forEach(u => { assert.equal(u.hp, X.HP.gunner); assert.ok(TR.unit(rs, u.cannon).gunners.indexOf(u.id) >= 0); });
    const sgn = s === 'p1' ? 1 : -1, back = s === 'p1' ? 0 : X.FIELD.h;
    by('cannon').forEach(c => {
      assert.equal(c.hp, X.HP.cannon);
      assert.equal(c.gunners.length, 1, 'one gunner per cannon');
      assert.equal(TR.cannonState(rs, c), 'ready');
      const g = TR.unit(rs, c.gunners[0]);
      assert.equal(g.x, c.x, 'the gunner stands straight behind its gun');
      assert.equal(sgn * (c.y - g.y), 50, 'one tile row behind (toward the own edge)');
      assert.deepEqual(TR.gunnerSpot(c, 0), { x: g.x, y: g.y });
    });
    // a chess formation on the 50 x 50 tiles: centres x = 50k, rows counted from the own edge (25 / 75 / 125)
    us.forEach(u => assert.equal(u.x % 50, 0, u.id + ' on a tile column'));
    const row = n => us.filter(u => u.y === back + sgn * (n * 50 - 25)).sort((a, b) => a.x - b.x);
    assert.equal(row(1).length + row(2).length + row(3).length, us.length, 'every figure stands on a tile-row centre of rows 1–3');
    // row 1: horses 100 · 200 | the General 300 | 500 (V2: three riders)
    assert.deepEqual(row(1).map(u => u.x), [100, 200, 500]);
    assert.ok(row(1).every(u => u.type === 'horse'));
    assert.equal(rs.camps[s].y, back + sgn * 25); assert.equal(rs.camps[s].x, 300);
    // row 2 (owner V10 set6): gunner 50 · archers 150 250 300 450 · warrior monk (shield) 350 · gunner 550
    assert.deepEqual(row(2).map(u => u.type + u.x), ['gunner50', 'archer150', 'archer250', 'archer300', 'shield350', 'archer450', 'gunner550']);
    // row 3 (owner V10 set6, START.grenadier 2): cannon 50 · foot 150 200 250 · grenadiers 300 350 · foot 400 450 · cannon 550 (pike line + 2 arquebusiers)
    assert.deepEqual(row(3).map(u => u.type + u.x), ['cannon50', 'foot150', 'foot200', 'foot250', 'grenadier300', 'grenadier350', 'foot400', 'foot450', 'cannon550']);
    us.forEach(u => assert.ok(sgn * (u.y - back) <= 150, u.id + ' within 3 rows of the own edge'));
    // V2 is not left / right symmetric any more (3 riders, 3 archers, 5 foot); the guns and their gunners still are
    us.filter(u => u.type === 'cannon' || u.type === 'gunner').forEach(u => assert.ok(us.some(o => o.type === u.type && o.y === u.y && o.x === 600 - u.x), u.id + ' has a mirror twin'));
  }
  let gi = 0;
  X.LINEUP.forEach(row => {
    // ADDENDUM 20: only the first START.grenadier grenadier rows are fielded (the rest are spare cells for a larger START)
    if (row.type === 'grenadier' && gi++ >= X.START.grenadier) { assert.equal(TR.unit(rs, 'p1:' + row.key), null); return; }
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
  assert.deepEqual(rs.islands.map(i => i.guards.p1), [0, 0, 0], 'castles / gold are UNGUARDED (no NPC)');
});

test('art keys: every unit names its cutout; JP horse riders, IN elephant riders; archers use the archer cutout', () => {
  const fs = require('fs'), path = require('path');
  const rs = fresh(2, { armies: { p1: 'tokugawa', p2: 'maurya' } });
  const exists = k => fs.existsSync(path.join(__dirname, '..', 'assets', 'cut', k + '.webp'));
  rs.units.forEach(u => {
    assert.ok(typeof u.art === 'string' && u.art.length, u.id + ' art');
    if (u.type === 'foot' || u.type === 'horse' || u.type === 'gunner' || u.type === 'archer') assert.ok(exists(u.art), u.id + ' → ' + u.art);
    assert.notEqual(u.type, 'cart', 'no carts');
  });
  TR.unitsOf(rs, 'p1').filter(u => u.type === 'horse').forEach(u => { assert.ok(/^jp-(rider|cavalry-shingen)$/.test(u.art)); assert.equal(u.mount, 'horse'); });
  TR.unitsOf(rs, 'p2').filter(u => u.type === 'horse').forEach(u => { assert.equal(u.art, 'in-elephant-rider'); assert.equal(u.mount, 'elephant'); });
  TR.unitsOf(rs, 'p1').filter(u => u.type === 'archer').forEach(u => assert.equal(u.art, 'jp-archer'));
  TR.unitsOf(rs, 'p2').filter(u => u.type === 'archer').forEach(u => assert.equal(u.art, 'in-archer'));
  TR.unitsOf(rs, 'p1').filter(u => u.type === 'foot').forEach(u => assert.ok(/^jp-/.test(u.art)));
  TR.unitsOf(rs, 'p2').filter(u => u.type === 'foot').forEach(u => assert.ok(/^in-/.test(u.art)));
  // the pseudo-piece carries art to the UI
  assert.equal(TR.pseudo(rs, 'p2:H-CL').mount, 'elephant');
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
  assert.equal(why(rs, { kind: 'order', ids: ['p2:F-CR'], to: { x: 300, y: 500 }, side: 'p2' }), 'turn');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:nope'], to: { x: 300, y: 500 } }), 'unit');
  assert.equal(why(rs, { kind: 'order', ids: ['p2:F-CR'], to: { x: 300, y: 500 } }), 'unit');
  assert.equal(why(rs, { kind: 'order', ids: [], to: { x: 300, y: 500 } }), 'unit');
  assert.equal(why(rs, { kind: 'attack', id: 'p1:F-CR', target: 'p1:F-L' }), 'target');
  assert.equal(why(rs, { kind: 'attack', id: 'p1:F-CR', target: 'camp:p1' }), 'target');
  // ADDENDUM 21: a cannon (or its gunner, standing for it) takes a persistent attack order (it fires once in range); 'gate:X' = 'fort:X'
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CN-L', target: 'p2:F-CR' }), null);
  assert.equal(why(rs, { kind: 'attack', id: 'p1:G-L', target: 'p2:F-CR' }), null);
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 300 }, target: 'gate:big' }), null);
  assert.equal(why(rs, { kind: 'attack', id: 'p1:CN-L', target: 'p1:F-L' }), 'target', 'never an own unit');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 300 }, target: 'camp:p1' }), 'target');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'gold');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon', pay: 'elixir' }), 'elixir');
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', pay: 'gems' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'dragon' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'gunner' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'cart' }), 'input', 'carts are removed');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p2' }), 'range');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:F-CR', target: 'gate:big' }), 'unit');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p1' }), 'target');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:A-L', target: 'gate:big' }), 'target', 'archers do not shoot gates');
  assert.equal(why(rs, { kind: 'crew', cannon: 'p1:CN-L', id: 'p1:F-L' }), 'crew', 'a full crew takes no one');
  // acted / carrying
  TR.unit(rs, 'p1:H-CL').acted = true;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:H-CL', target: 'gate:big' }), 'acted');
  TR.unit(rs, 'p1:F-CR').gold = 3;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:F-CR', target: 'gate:big' }), 'carrying');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-CR'], to: { x: 300, y: 300 }, target: 'gate:big' }), 'carrying');
  // reload: a cannon fires every other own turn; a fired cannon can't move that round
  put(rs, 'p2:F-CR', 80, 400); // an enemy footman within the left cannon's range
  ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' });
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-CR' }), 'reload');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 120 } }), 'fired');
  // one gunner per cannon: lose it and the gun is silenced (no fire, no move) — no 'anchored' middle state
  rs.units = rs.units.filter(u => u.id !== 'p1:G-R');
  TR.unit(rs, 'p1:CN-R').gunners[0] = null;
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-R', target: 'gate:e' }), 'crew');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-R'], to: { x: 520, y: 120 } }), 'crew');
  // fresh: a unit bought this turn can't move (but stands and defends)
  rs.purse.p1 = 40;
  const ev = ok(rs, { kind: 'buy', unit: 'archer' });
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
  ['budget', 'crew', 'elixir'].forEach(w => assert.ok(TR.WHYS.indexOf(w) >= 0));
});

test('manual action budget: move 2 riders, 2 infantry, 1 archer per turn; over-budget is rejected; stop frees it; cannons never move', (t) => {
  // ADDENDUM 21: the budget is OFF by default (BUDGET.enabled false); the machinery still works when switched on
  assert.equal(X.BUDGET.enabled, false);
  X.BUDGET.enabled = true; t.after(() => { X.BUDGET.enabled = false; });
  const rs = fresh(37);
  const b0 = TR.budget(rs, 'p1');
  assert.deepEqual([b0.move.horse.cap, b0.move.foot.cap, b0.move.archer.cap], [2, 2, 1]); // ADDENDUM 20 judge: horse 1 → 2
  assert.deepEqual(b0.fire, { cannon: 1, archer: 1 });
  // two infantry are fine; a third is over budget
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 90, y: 300 } });
  ok(rs, { kind: 'order', ids: ['p1:F-CL'], to: { x: 180, y: 300 } });
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-CR'], to: { x: 300, y: 300 } }), 'budget');
  assert.equal(TR.budget(rs, 'p1').move.foot.left, 0);
  assert.equal(TR.canAct(rs, 'p1:F-CR'), false);
  assert.equal(TR.canAct(rs, 'p1:F-L'), true, 're-ordering an already-moved unit is free');
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 95, y: 320 } }); // re-order: still free
  // two riders, one archer
  ok(rs, { kind: 'order', ids: ['p1:H-L'], to: { x: 120, y: 300 } });
  ok(rs, { kind: 'order', ids: ['p1:H-CL'], to: { x: 300, y: 300 } });
  assert.equal(why(rs, { kind: 'order', ids: ['p1:H-R'], to: { x: 420, y: 300 } }), 'budget');
  ok(rs, { kind: 'order', ids: ['p1:A-L'], to: { x: 210, y: 300 } });
  assert.equal(why(rs, { kind: 'order', ids: ['p1:A-R'], to: { x: 390, y: 300 } }), 'budget');
  // stop frees the budget again
  ok(rs, { kind: 'stop', ids: ['p1:F-L'] });
  assert.equal(TR.budget(rs, 'p1').move.foot.left, 1);
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-CR'], to: { x: 300, y: 300 } }), null);
  // a ready cannon never moves in the manual mode (not in the move budget)
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 200 } }), 'budget');
  // a fresh turn resets the budget
  ok(rs, { kind: 'endTurn' }); ok(rs, { kind: 'endTurn' });
  assert.equal(TR.budget(rs, 'p1').move.foot.left, 2);
});

test('standing orders persist across turns; a move order holds on arrival (HOLD.turns), then clears', () => {
  const rs = fresh(5, { auto: false });   // (no auto-march: the foe stays home)
  ok(rs, { kind: 'order', ids: ['p1:F-CR'], to: { x: 300, y: 330 } });
  const u = TR.unit(rs, 'p1:F-CR');
  assert.equal(u.order.kind, 'move');
  pass(rs);
  assert.ok(u.y > 240, 'moved');
  for (let i = 0; i < 4 && u.order && u.order.hold == null; i++) pass(rs);
  assert.ok(u.order && u.order.hold != null, 'ADDENDUM 21: arrived → holding');
  assert.ok(Math.abs(u.x - 300) <= 12 && Math.abs(u.y - 330) <= 12 + X.SPACING, 'arrived near the spot');
  for (let i = 0; i < X.HOLD.turns + 1 && u.order; i++) pass(rs);
  assert.equal(u.order, null, 'the hold ran out');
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
  const g = TR.formation(rs, ['p1:F-CR', 'p1:G-L'], { x: 300, y: 300 });
  assert.deepEqual(g.map(r => r.id), ['p1:F-CR']);
});

test('a ready cannon moves with its gunner beside the barrel (legacy capability; manual mode keeps cannons emplaced)', () => {
  const rs = fresh(7); rs.manual = false; // the manual budget forbids cannon moves; the walk machinery still works when off
  ok(rs, { kind: 'order', ids: ['p1:G-L'], to: { x: 80, y: 200 } }); // the gunner stands for its cannon
  const c = TR.unit(rs, 'p1:CN-L');
  assert.equal(c.order.kind, 'move');
  const ev = ok(rs, { kind: 'endTurn' });
  assert.ok(c.y > 85, 'the gun rolled forward');
  assert.ok(ev.some(e => e.t === 'move' && e.with === 'p1:CN-L'));
  c.gunners.forEach((gid, i) => { const g = TR.unit(rs, gid), sp = TR.gunnerSpot(c, i); assert.equal(g.x, sp.x); assert.equal(g.y, sp.y); });
});

test('fort detour: a walk past an island never stops inside a fort the side cannot enter', () => {
  const rs = fresh(7, { auto: false });   // ADDENDUM 21: no auto-march after the hold
  only(rs, ['p1:H-CL', 'p2:F-CR']);
  put(rs, 'p2:F-CR', 30, 950);
  ok(rs, { kind: 'order', ids: ['p1:H-CL'], to: { x: 300, y: 640 } });
  const path = TR.pathOf(rs, 'p1:H-CL', { x: 300, y: 640 });
  assert.ok(path.length >= 3, 'a detour waypoint');
  const big = TR.island(rs, 'big');
  for (let i = 0; i < 8; i++) {
    pass(rs);
    const u = TR.unit(rs, 'p1:H-CL');
    const isl = TR.islandAt(rs, u);
    assert.ok(!isl || isl.owner === 'p1', 'never inside an enemy / npc fort at ' + u.x + ',' + u.y);
    assert.ok(Math.hypot(u.x - big.x, u.y - big.y) >= big.r - 1);
  }
  assert.ok(TR.unit(rs, 'p1:H-CL').y > 560, 'got past the island');
});

test('settle: two units sent to one spot never stack (at least SPACING × SETTLE_MIN apart)', () => {
  const rs = fresh(8);
  only(rs, ['p1:F-L', 'p1:F-R', 'p2:F-CR']);
  put(rs, 'p2:F-CR', 30, 950);
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 300, y: 300 } });
  ok(rs, { kind: 'order', ids: ['p1:F-R'], to: { x: 300, y: 300 } });
  for (let i = 0; i < 4; i++) pass(rs);
  const a = TR.unit(rs, 'p1:F-L'), b = TR.unit(rs, 'p1:F-R');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= X.SPACING * X.SETTLE_MIN - 1, 'spaced: ' + JSON.stringify([a.x, a.y, b.x, b.y]));
});

test('ZOC: entering contact with an enemy stops the walk (zoc event); starting in contact does not', () => {
  const rs = fresh(9);
  only(rs, ['p1:F-CR', 'p2:F-CR']);
  put(rs, 'p1:F-CR', 300, 300);
  put(rs, 'p2:F-CR', 300, 420);
  ok(rs, { kind: 'order', ids: ['p1:F-CR'], to: { x: 300, y: 700 } });
  const ev = ok(rs, { kind: 'endTurn' });
  assert.ok(ev.find(e => e.t === 'zoc'), 'zoc');
  const u = TR.unit(rs, 'p1:F-CR');
  assert.ok(Math.hypot(u.x - 300, u.y - 420) <= X.ZOC + 1);
  assert.equal(TR.engaged(rs, 'p1:F-CR'), true);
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

test('the General falls to a cannon shot (ADDENDUM 19): NOT over — a third routed, morale broken, the Camp no target any more', () => {
  let done = null, evs = null;
  for (let s = 1; s < 60 && !done; s++) {
    const rs = fresh(s);
    rs.camps.p2.hp = 1;
    put(rs, 'p1:CN-L', 300, 800);
    rs.round = 3;
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p2' });
    const f = ev.find(e => e.t === 'fire');
    assert.equal(f.p, TR.curveAt(X.CANNON.CURVE, f.d), 'ADDENDUM 20: the distance curve (175 steps: about half)');
    if (f.hit) { done = rs; evs = ev; }
  }
  assert.ok(done);
  assert.equal(done.over, null, 'the General\'s fall is not defeat');
  assert.equal(done.camps.p2.hp, 0); assert.equal(done.camps.p2.fallen, true);
  const gf = evs.find(e => e.t === 'generalFall'), ro = evs.find(e => e.t === 'routed');
  assert.equal(gf.side, 'p2'); assert.equal(gf.by, 'p1');
  const n0 = 17 + X.START.grenadier;
  assert.equal(gf.ids.length, Math.ceil(n0 / X.MORALE.rout), '1 / MORALE.rout (rounded up) of the ' + n0 + ' written off');
  assert.deepEqual(ro.ids, gf.ids); assert.equal(ro.cause, 'general');
  gf.ids.forEach(id => assert.equal(TR.unit(done, id), null, id + ' gone'));
  assert.equal(TR.unitsOf(done, 'p2').length, n0 - gf.ids.length);
  assert.equal(done.stats.p1.general, 1);
  assert.equal(TR.score(done, 'p1').points.general, X.SCORE.general);
  // the Camp can no longer be attacked or shot
  assert.equal(TR.check(done, { kind: 'fire', cannon: 'p1:CN-R', target: 'camp:p2' }) !== null, true);
  assert.ok(!TR.targetsFor(done, 'p1:H-L').some(t => t.target === 'camp:p2'));
  assert.equal(TR.preview(done, 'p1:H-L', 'camp:p2'), null);
  // broken morale: shots and fights of p2 are worse, p1 untouched
  assert.equal(TR._.moraleShot(done, 'p2'), X.MORALE.shot); assert.equal(TR._.moraleFight(done, 'p2'), X.MORALE.fight);
  assert.equal(TR._.moraleShot(done, 'p1'), 0); assert.equal(TR._.moraleFight(done, 'p1'), 0);
});

test('the General\'s fall: the rearmost go first, a cannon with its gunner, never the whole army; morale in fights and shots', (t) => {
  // the write-off rule at MORALE.rout 3 (V2 plays 8: one in eight)
  const rout0 = X.MORALE.rout; X.MORALE.rout = 3; t.after(() => { X.MORALE.rout = rout0; });
  const rs = fresh(21);
  // p2 keeps: its cannon CN-L + gunner G-L (rearmost row 2/3 at x 50), H-L (row 1), and a far forward footman
  only(rs, ['p1:H-L', 'p1:CN-R', 'p1:G-R', 'p2:CN-L', 'p2:G-L', 'p2:H-L', 'p2:F-R']);
  put(rs, 'p2:F-R', 450, 500);
  const out = [];
  const gone = TR._.generalFall(rs, 'p2', 'p1', 'p1:H-L', out);
  // 4 units → ceil(4 / 3) = 2 wanted: the rider (nearest the Camp), then the gun group — the cannon with its gunner (3 in all, not 4)
  assert.deepEqual(gone, ['p2:H-L', 'p2:CN-L', 'p2:G-L']);
  assert.ok(!gone.includes('p2:F-R'), 'the forward footman stays');
  if (gone.includes('p2:CN-L')) assert.ok(gone.includes('p2:G-L'), 'the gunner goes with its gun');
  // never the whole army: a lone survivor is never written off
  const r2 = fresh(22); only(r2, ['p1:H-L', 'p2:F-L']);
  assert.deepEqual(TR._.generalFall(r2, 'p2', 'p1', null, []), []);
  assert.ok(TR.unit(r2, 'p2:F-L'));
  // morale: the shot odds of a broken side drop by MORALE.shot; the fight preview counts MORALE.fight
  const r3 = fresh(23); put(r3, 'p2:CN-L', 150, 600); r3.round = 3; r3.side = 'p2'; // x 150: a clear line past the west fort
  const p0 = TR.shotOdds(r3, 'p2:CN-L', 'p1:F-L').p;
  r3.camps.p2.fallen = true; r3.camps.p2.hp = 0;
  const p1 = TR.shotOdds(r3, 'p2:CN-L', 'p1:F-L');
  assert.equal(p1.morale, X.MORALE.shot); assert.equal(p1.p, Math.max(X.CANNON.min, p0 + X.MORALE.shot));
  const r4 = fresh(24); only(r4, ['p1:F-L', 'p2:F-L', 'p2:H-L']); put(r4, 'p1:F-L', 300, 500); put(r4, 'p2:F-L', 300, 560);
  const a = TR.preview(r4, 'p1:F-L', 'p2:F-L');
  r4.camps.p2.fallen = true;
  const b = TR.preview(r4, 'p1:F-L', 'p2:F-L');
  assert.equal(b.moraleD, X.MORALE.fight); assert.equal(a.moraleD, 0);
  assert.ok(b.win > a.win, 'easier against a broken side');
});

test('wipe-out (ADDENDUM 19): the last enemy troop destroyed → an immediate win', () => {
  let done = null;
  for (let s = 1; s < 80 && !done; s++) {
    const rs = fresh(s);
    only(rs, ['p1:CN-L', 'p1:G-L', 'p2:F-L']);
    put(rs, 'p2:F-L', 50, 400); rs.round = 3;
    TR.unit(rs, 'p2:F-L').hp = TR.dmgPts('cannon', 'foot'); // ADDENDUM 20: already wounded — one more ball fells him
    const ev = ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-L' });
    if (ev.find(e => e.t === 'fire').hit) done = { rs, ev };
  }
  assert.ok(done);
  assert.equal(done.rs.over.reason, 'wipe'); assert.equal(done.rs.over.winner, 'p1');
  assert.ok(done.ev.some(e => e.t === 'over' && e.reason === 'wipe'));
});

test('score / timeUp (ADDENDUM 19): points = banked gold + 2 per kill + 10 for the General; tie → kills, then a draw', () => {
  const rs = fresh(25);
  rs.banked.p1 = 7; rs.stats.p1.kills = 3; rs.stats.p2.kills = 4; rs.banked.p2 = 4; rs.stats.p2.general = 1;
  assert.deepEqual(TR.score(rs, 'p1'), { gold: 7, kills: 3, general: 0, forts: 0, total: 7 + 3 * X.SCORE.kill, points: { gold: 7, kills: 3 * X.SCORE.kill, general: 0, fort: 0 } });   // design21: forts / points.fort (real time only); owner V10: kill = 1
  assert.equal(TR.score(rs, 'p2').total, 4 + 4 * X.SCORE.kill + X.SCORE.general);
  const ev = TR.timeUp(rs);
  assert.ok(ev.some(e => e.t === 'timeUp'));
  assert.equal(rs.over.reason, 'time'); assert.equal(rs.over.winner, 'p2');
  assert.equal(rs.over.score.p2.total, 18); assert.equal(rs.over.score.p1.total, 10);   // owner V10: kill = 1 (p2 4+4+10, p1 7+3)
  assert.equal(rs.log[rs.log.length - 1].kind, 'timeUp', 'logged (replayable)');
  assert.equal(TR.timeUp(rs)[0].why, 'over', 'once only');
  // tie on points → more kills wins
  const r2 = fresh(26); r2.banked.p1 = 3; r2.banked.p2 = 2; r2.stats.p1.kills = 1; r2.stats.p2.kills = 2;   // owner V10: kill = 1 → tie on points (4 = 4), p2 wins on more kills
  TR.timeUp(r2); assert.equal(r2.over.winner, 'p2'); assert.equal(r2.over.reason, 'time');
  // equal points and kills → a draw
  const r3 = fresh(27); TR.timeUp(r3); assert.equal(r3.over.winner, null); assert.equal(r3.over.reason, 'draw');
  // a replay rebuilds the time-up
  const r4 = fresh(28); ok(r4, { kind: 'endTurn' }); TR.timeUp(r4);
  const rp = TR.replay(r4.cfg, r4.log); assert.deepEqual(rp.over, r4.over);
  // passTurn = the normal endTurn for a turn whose timer ran out
  const r5 = fresh(29); const pe = TR.passTurn(r5);
  assert.ok(pe.some(e => e.t === 'turnEnd' && e.side === 'p1')); assert.equal(r5.side, 'p2');
});

function atLimit(seed) {
  const rs = fresh(seed);
  rs.round = X.TURNS.limit; rs.side = 'p2'; rs.ply = (rs.round - 1) * 2 + 1;
  rs.units = rs.units.filter(u => !TR.mobile(u) || u.type === 'foot');
  return rs;
}
test('the round cap (TURNS.limit, a safety net) ends the match by points like a time-out; no overtime any more', () => {
  assert.ok(X.TURNS.limit >= 30, 'a high cap');
  let rs = atLimit(11); rs.banked.p1 = 3;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limit'); assert.equal(rs.over.winner, 'p1');
  rs = atLimit(12); rs.stats.p2.kills = 1;
  ok(rs, { kind: 'endTurn' }); assert.equal(rs.over.reason, 'limit'); assert.equal(rs.over.winner, 'p2');
  rs = atLimit(15); TR.island(rs, 'big').owner = 'p1'; rs.castleChangedAt = rs.ply;
  const ev = ok(rs, { kind: 'endTurn' });
  assert.ok(!ev.some(e => e.t === 'overtime'), 'no overtime');
  assert.equal(rs.over.reason, 'draw', 'the castle alone decides nothing'); assert.equal(rs.over.winner, null);
  TR.REASONS.forEach(r => assert.equal(typeof r, 'string'));
  ['wipe', 'time', 'limit'].forEach(r => assert.ok(TR.REASONS.indexOf(r) >= 0));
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
  assert.deepEqual(shop.map(r => r.unit).sort(), ['archer', 'cannon', 'foot', 'grenadier', 'horse']);
  shop.forEach(r => { assert.equal(r.price, X.PRICE[r.unit]); assert.equal(r.priceElixir, X.PRICE_ELIXIR[r.unit]); });
  // design21 V2 squad card: row.n = figures one buy lands (TREASURE_V8.SQUAD; real time only — this is a turn game: 1)
  shop.forEach(r => assert.equal(r.n, 1));
  assert.equal(shop.find(r => r.unit === 'foot').why, null);
  assert.equal(shop.find(r => r.unit === 'cannon').why, 'gold');
  assert.equal(shop.find(r => r.unit === 'cannon').whyElixir, 'elixir');
  const ts = TR.targetsFor(rs, 'p1:H-CL');
  assert.ok(ts.some(t => t.target === 'gate:big'));
  assert.ok(ts.some(t => t.target === 'camp:p2' && t.reachable === false));
  assert.equal(TR.pseudo(rs, 'p1:K').general, true);
  assert.equal(TR.pseudo(rs, 'gate:big:p1').guards, 0, 'castles are unguarded');
  assert.equal(TR.shim(rs).board.length, 2 * (17 + X.START.grenadier) + 2); // 19 units a side + 2 camps
  assert.equal(TR.result(rs), null);
  assert.equal(TR.value(rs, 'p1'), TR.value(rs, 'p2'));
  assert.deepEqual(TR.CANNON_STATES, ['ready', 'silenced']);
  // ranks / status exposed for the UI (chevrons / red-droplet / shield)
  const rider = TR.pseudo(rs, 'p1:H-L');
  assert.equal(rider.rank, 0); assert.equal(rider.wins, 0); assert.equal(rider.wounded, false);
  assert.equal(typeof rider.defending, 'boolean');
  assert.equal(TR.rankOf(0), 0); assert.equal(TR.rankOf(1), 1); assert.equal(TR.rankOf(2), 2); assert.equal(TR.rankOf(4), 3);
});
