'use strict';
/* V8 «Сокровища» / Treasure — the engine rules (js/treasure.js) after owner fix #1 (+ addenda A, B): one figure = one unit; the
   lineup (back line cannon L, cart, cart, cannon R with two gunners per cannon; front 3 riders + 5 infantry) and its mirror; art
   keys per culture (JP horse riders, IN elephant riders, 4 different passenger faces per cart); turn alternation and ply; every
   reject reason; standing orders, formation offsets, fort detours, settle spacing, ZOC; rout; the Camp win; the limit chain,
   overtime once; walls and drums; the UI queries. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

test('lineup (BASH BATTLE): one figure = one unit — 2 cannons (1 gunner each), 4 archers, 3 riders, 5 infantry a side; p2 mirrored', () => {
  const rs = fresh(1);
  for (const s of ['p1', 'p2']) {
    const us = TR.unitsOf(rs, s);
    const by = t => us.filter(u => u.type === t);
    assert.equal(us.length, 16);
    assert.equal(by('cannon').length, 2);
    assert.equal(by('gunner').length, 2);
    assert.equal(by('cart').length, 0, 'no carts');
    assert.equal(by('archer').length, 4);
    assert.equal(by('horse').length, 3);
    assert.equal(by('foot').length, 5);
    assert.equal(us.filter(TR.mobile).length, 12);
    assert.ok(us.filter(TR.mobile).length < X.CAPS.units, 'room under the unit cap to buy');
    by('foot').forEach(u => { assert.equal(u.hp, X.HP.foot); assert.equal(u.hp, 1); assert.equal(TR.men(u), 1); });
    by('archer').forEach(u => { assert.equal(u.hp, X.HP.archer); assert.equal(u.hp, 1); assert.equal(TR.men(u), 1); });
    by('horse').forEach(u => { assert.equal(u.hp, X.HP.rider); assert.equal(u.hp, 2); assert.equal(TR.men(u), 1); });
    by('gunner').forEach(u => { assert.equal(u.hp, 1); assert.ok(TR.unit(rs, u.cannon).gunners.indexOf(u.id) >= 0); });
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
    // ADDENDUM 17: a chess formation on the 50 x 50 tile rows, counted from the own edge (tile-row centres 25 / 75 / 125)
    const row = n => us.filter(u => u.y === back + sgn * (n * 50 - 25)).sort((a, b) => a.x - b.x);
    assert.equal(row(1).length + row(2).length + row(3).length, 16, 'every figure stands on a tile-row centre of rows 1–3');
    // row 1: the 3 riders, on the General's line (the Camp at the centre of that row)
    assert.deepEqual(row(1).map(u => u.type), ['horse', 'horse', 'horse']);
    assert.equal(rs.camps[s].y, back + sgn * 25); assert.equal(rs.camps[s].x, 300);
    const r1 = row(1).map(u => u.x).concat([rs.camps[s].x]).sort((a, b) => a - b);
    r1.slice(1).forEach((x, i) => assert.equal(x - r1[i], 100, 'row 1: even gaps (riders + General)'));
    // row 2: the 4 archers between the 2 gunners, even gaps
    assert.deepEqual(row(2).map(u => u.type), ['gunner', 'archer', 'archer', 'archer', 'archer', 'gunner']);
    row(2).slice(1).forEach((u, i) => assert.equal(u.x - row(2)[i].x, 92, 'row 2: even gaps'));
    // row 3: the 5 infantry in the centre, a cannon on each flank; infantry evenly spaced and centred
    assert.deepEqual(row(3).map(u => u.type), ['cannon', 'foot', 'foot', 'foot', 'foot', 'foot', 'cannon']);
    const f3 = by('foot').sort((a, b) => a.x - b.x);
    f3.slice(1).forEach((u, i) => assert.equal(u.x - f3[i].x, 70, 'row 3: even infantry gaps'));
    assert.equal(f3[2].x, 300, 'infantry centred');
    // the whole army stands in the first 3 tile rows (the rest of the field is open to march up)
    us.forEach(u => assert.ok(sgn * (u.y - back) <= 150, u.id + ' within 3 rows of the own edge'));
    // left / right symmetric except the riders (3 riders + the General cannot be)
    us.filter(u => u.type !== 'horse').forEach(u => assert.ok(us.some(o => o.type === u.type && o.y === u.y && o.x === 600 - u.x), u.id + ' has a mirror twin'));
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
  assert.equal(why(rs, { kind: 'attack', id: 'p1:G-L', target: 'p2:F-C' }), 'target');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 300 }, target: 'gate:big' }), 'target');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'gold');
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon', pay: 'elixir' }), 'elixir');
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', pay: 'gems' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'dragon' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'gunner' }), 'input');
  assert.equal(why(rs, { kind: 'buy', unit: 'cart' }), 'input', 'carts are removed');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p2' }), 'range');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:F-C', target: 'gate:big' }), 'unit');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'camp:p1' }), 'target');
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:A-L', target: 'gate:big' }), 'target', 'archers do not shoot gates');
  assert.equal(why(rs, { kind: 'crew', cannon: 'p1:CN-L', id: 'p1:F-L' }), 'crew', 'a full crew takes no one');
  // acted / carrying
  TR.unit(rs, 'p1:H-C').acted = true;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:H-C', target: 'gate:big' }), 'acted');
  TR.unit(rs, 'p1:F-C').gold = 3;
  assert.equal(why(rs, { kind: 'attack', id: 'p1:F-C', target: 'gate:big' }), 'carrying');
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-C'], to: { x: 300, y: 300 }, target: 'gate:big' }), 'carrying');
  // reload: a cannon fires every other own turn; a fired cannon can't move that round
  put(rs, 'p2:F-C', 80, 400); // an enemy footman within the left cannon's range
  ok(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-C' });
  assert.equal(why(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-C' }), 'reload');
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

test('manual action budget: move 1 rider, 2 infantry, 1 archer per turn; over-budget is rejected; stop frees it; cannons never move', () => {
  const rs = fresh(37);
  const b0 = TR.budget(rs, 'p1');
  assert.deepEqual([b0.move.horse.cap, b0.move.foot.cap, b0.move.archer.cap], [1, 2, 1]);
  assert.deepEqual(b0.fire, { cannon: 1, archer: 1 });
  // two infantry are fine; a third is over budget
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 90, y: 300 } });
  ok(rs, { kind: 'order', ids: ['p1:F-CL'], to: { x: 180, y: 300 } });
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-C'], to: { x: 300, y: 300 } }), 'budget');
  assert.equal(TR.budget(rs, 'p1').move.foot.left, 0);
  assert.equal(TR.canAct(rs, 'p1:F-C'), false);
  assert.equal(TR.canAct(rs, 'p1:F-L'), true, 're-ordering an already-moved unit is free');
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 95, y: 320 } }); // re-order: still free
  // one rider, one archer
  ok(rs, { kind: 'order', ids: ['p1:H-L'], to: { x: 120, y: 300 } });
  assert.equal(why(rs, { kind: 'order', ids: ['p1:H-C'], to: { x: 300, y: 300 } }), 'budget');
  ok(rs, { kind: 'order', ids: ['p1:A-L'], to: { x: 210, y: 300 } });
  assert.equal(why(rs, { kind: 'order', ids: ['p1:A-R'], to: { x: 390, y: 300 } }), 'budget');
  // stop frees the budget again
  ok(rs, { kind: 'stop', ids: ['p1:F-L'] });
  assert.equal(TR.budget(rs, 'p1').move.foot.left, 1);
  assert.equal(why(rs, { kind: 'order', ids: ['p1:F-C'], to: { x: 300, y: 300 } }), null);
  // a ready cannon never moves in the manual mode (not in the move budget)
  assert.equal(why(rs, { kind: 'order', ids: ['p1:CN-L'], to: { x: 80, y: 200 } }), 'budget');
  // a fresh turn resets the budget
  ok(rs, { kind: 'endTurn' }); ok(rs, { kind: 'endTurn' });
  assert.equal(TR.budget(rs, 'p1').move.foot.left, 2);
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
  const g = TR.formation(rs, ['p1:F-C', 'p1:G-L'], { x: 300, y: 300 });
  assert.deepEqual(g.map(r => r.id), ['p1:F-C']);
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
  assert.deepEqual(shop.map(r => r.unit).sort(), ['archer', 'cannon', 'foot', 'horse']);
  shop.forEach(r => { assert.equal(r.price, X.PRICE[r.unit]); assert.equal(r.priceElixir, X.PRICE_ELIXIR[r.unit]); });
  assert.equal(shop.find(r => r.unit === 'foot').why, null);
  assert.equal(shop.find(r => r.unit === 'cannon').why, 'gold');
  assert.equal(shop.find(r => r.unit === 'cannon').whyElixir, 'elixir');
  const ts = TR.targetsFor(rs, 'p1:H-C');
  assert.ok(ts.some(t => t.target === 'gate:big'));
  assert.ok(ts.some(t => t.target === 'camp:p2' && t.reachable === false));
  assert.equal(TR.pseudo(rs, 'p1:K').general, true);
  assert.equal(TR.pseudo(rs, 'gate:big:p1').guards, 0, 'castles are unguarded');
  assert.equal(TR.shim(rs).board.length, 34); // 16 units a side + 2 camps
  assert.equal(TR.result(rs), null);
  assert.equal(TR.value(rs, 'p1'), TR.value(rs, 'p2'));
  assert.deepEqual(TR.CANNON_STATES, ['ready', 'silenced']);
  // ranks / status exposed for the UI (chevrons / red-droplet / shield)
  const rider = TR.pseudo(rs, 'p1:H-L');
  assert.equal(rider.rank, 0); assert.equal(rider.wins, 0); assert.equal(rider.wounded, false);
  assert.equal(typeof rider.defending, 'boolean');
  assert.equal(TR.rankOf(0), 0); assert.equal(TR.rankOf(1), 1); assert.equal(TR.rankOf(2), 2); assert.equal(TR.rankOf(4), 3);
});
