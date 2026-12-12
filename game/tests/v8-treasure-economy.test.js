'use strict';
/* V8 «Сокровища» / Treasure — the economy (js/treasure.js): two currencies. Gold: looting (a unit inside an owned fort loads up to
   its capacity, heads home and unloads in the home band: purse and banked; a cart loops back to a fort that still has gold) and
   the kill bounty. Elixir: a slow passive trickle at the start of every own turn, capped. Both buy units: buy { unit, pay:
   'gold' | 'elixir' }; prices follow the owner ladder (the same number in both currencies; ADDENDUM 24: a real-time battle buys
   with elixir only — see the last test); a bought unit is one
   figure (a cannon comes with its two gunners), fresh at home; the unit cap. Carrying units can't attack; a killed carrier drops
   a sack that the other side can pick up. */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, X, fresh, only, put, ok, why, pass } = require('./v8-treasure-helpers.js');

test('capacity: infantry 1, a rider 2; archers, gunners and cannons carry nothing', () => {
  const rs = fresh(1);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:F-L')), X.CARRY.foot);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:H-L')), X.CARRY.rider);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:A-L')), 0);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:G-L')), 0);
  assert.equal(TR.capacity(TR.unit(rs, 'p1:CN-L')), 0);
});

test('load → home → unload: the full gold loop of a rider carrier', () => {
  const rs = fresh(2, { auto: false });   // ADDENDUM 21: no auto-march (an idle rider would march off the fort)
  only(rs, ['p1:H-L', 'p2:CN-L']);
  const isl = TR.island(rs, 'w'); isl.owner = 'p1';
  put(rs, 'p1:H-L', isl.x, isl.y);
  let ev = ok(rs, { kind: 'endTurn' });
  const ld = ev.find(e => e.t === 'load');
  assert.ok(ld); assert.equal(ld.gold, Math.min(X.CARRY.rider, X.GOLD.small)); assert.equal(isl.gold, X.GOLD.small - ld.gold);
  const c = TR.unit(rs, 'p1:H-L');
  assert.equal(c.order.kind, 'home'); assert.equal(c.order.from, 'w');
  assert.equal(TR.carrying(c), true);
  ok(rs, { kind: 'endTurn' });
  assert.equal(why(rs, { kind: 'attack', id: 'p1:H-L', target: 'gate:big' }), 'carrying');
  let unloaded = null;
  for (let i = 0; i < 8 && !unloaded; i++) { ev = pass(rs); unloaded = ev.find(e => e.t === 'unload'); }
  assert.ok(unloaded, 'unloaded at home');
  assert.equal(rs.banked.p1, ld.gold);
  assert.equal(rs.purse.p1, X.GOLD.start + ld.gold);
  assert.ok(rs.stats.p1.firstGoldRound != null);
});

test('a killed carrier drops a sack; the other side picks it up', () => {
  let done = null;
  for (let s = 1; s < 80 && !done; s++) {
    const r = fresh(s, { auto: false });
    only(r, ['p1:F-L', 'p1:A-R', 'p2:F-R', 'p2:CN-L', 'p2:G-L']);   // (p1:A-R stays home: a wiped-out side would end the match)
    put(r, 'p1:F-L', 180, 500); TR.unit(r, 'p1:F-L').gold = 1;
    TR.unit(r, 'p1:F-L').hp = TR.dmgPts('cannon', 'foot'); // ADDENDUM 20: wounded — one more ball fells the carrier
    const c = TR.unit(r, 'p2:CN-L'); c.x = 180; c.y = 700;
    c.gunners.forEach((g, i) => { const u = TR.unit(r, g), sp = TR.gunnerSpot(c, i); u.x = sp.x; u.y = sp.y; });
    put(r, 'p2:F-R', 180, 620);
    ok(r, { kind: 'endTurn' });
    const ev = ok(r, { kind: 'fire', cannon: 'p2:CN-L', target: 'p1:F-L' });
    if (ev.find(e => e.t === 'drop')) done = r;
  }
  assert.ok(done);
  assert.equal(done.sacks.length, 1); assert.equal(done.sacks[0].gold, 1);
  ok(done, { kind: 'order', ids: ['p2:F-R'], to: { x: 180, y: 500 } });
  const ev = ok(done, { kind: 'endTurn' });
  assert.ok(ev.find(e => e.t === 'pickup'), 'picked up');
  assert.equal(done.sacks.length, 0);
  assert.equal(TR.unit(done, 'p2:F-R').gold, 1);
});

test('elixir: +ELIXIR.per at the start of every own turn, capped at ELIXIR.cap; turnStart carries both currencies', () => {
  const rs = fresh(3);
  const e0 = rs.elixir.p2;
  const ev = ok(rs, { kind: 'endTurn' });
  assert.equal(rs.elixir.p2, Math.min(X.ELIXIR.cap, e0 + X.ELIXIR.per));
  const ts = ev.find(e => e.t === 'turnStart');
  assert.equal(ts.side, 'p2'); assert.equal(ts.elixir, rs.elixir.p2); assert.equal(ts.gold, rs.purse.p2);
  assert.ok(ev.some(e => e.t === 'elixir' && e.side === 'p2' && e.gain === X.ELIXIR.per));
  assert.equal(rs.elixir.p1, X.ELIXIR.start, 'only the side whose turn starts gains');
  for (let i = 0; i < X.ELIXIR.cap + 1 && !rs.over; i++) pass(rs);
  assert.equal(rs.elixir.p1, X.ELIXIR.cap); assert.equal(rs.elixir.p2, X.ELIXIR.cap);
  assert.ok(X.ELIXIR.per <= 1 && X.ELIXIR.cap <= 10, 'a slow trickle');
});

test('buying with gold or elixir: the price in that currency, one figure, fresh at home, events', () => {
  const rs = fresh(4);
  rs.units = rs.units.filter(u => ['p1:F-L', 'p1:F-R'].indexOf(u.id) < 0); // room under the unit cap
  rs.purse.p1 = 30; rs.elixir.p1 = 10;
  let ev = ok(rs, { kind: 'buy', unit: 'horse' });
  let b = ev.find(e => e.t === 'buy');
  assert.equal(b.pay, 'gold'); assert.equal(b.cost, X.PRICE.horse);
  assert.equal(rs.purse.p1, 30 - X.PRICE.horse); assert.equal(b.purse, rs.purse.p1); assert.equal(b.elixir, rs.elixir.p1);
  const u = TR.unit(rs, b.id);
  assert.ok(/^p1:H\d+$/.test(u.id)); assert.equal(u.hp, X.HP.rider); assert.equal(TR.men(u), 1);
  assert.equal(u.spawnRound, rs.round); assert.ok(TR.inBand('p1', u)); assert.equal(TR.fresh(rs, u), true);
  assert.equal(u.art.slice(0, 3), 'jp-'); assert.equal(u.mount, 'horse');
  ev = ok(rs, { kind: 'buy', unit: 'foot', pay: 'elixir' });
  b = ev.find(e => e.t === 'buy');
  assert.equal(b.pay, 'elixir'); assert.equal(b.cost, X.PRICE_ELIXIR.foot);
  assert.equal(rs.elixir.p1, 10 - X.PRICE_ELIXIR.foot); assert.equal(rs.purse.p1, 30 - X.PRICE.horse);
  assert.equal(TR.unit(rs, b.id).hp, X.HP.foot);
  ev = ok(rs, { kind: 'buy', unit: 'archer' });
  const c = TR.unit(rs, ev.find(e => e.t === 'buy').id);
  assert.ok(/^p1:A\d+$/.test(c.id)); assert.equal(c.hp, X.HP.archer); assert.equal(c.type, 'archer');
  ev = ok(rs, { kind: 'buy', unit: 'cannon' });
  b = ev.find(e => e.t === 'buy');
  const cn = TR.unit(rs, b.id);
  assert.equal(b.gunners.length, 1); assert.deepEqual(cn.gunners, b.gunners);
  b.gunners.forEach(g => { assert.equal(TR.unit(rs, g).type, 'gunner'); assert.equal(TR.unit(rs, g).cannon, cn.id); });
  assert.equal(TR.cannonState(rs, cn), 'ready');
  const st = rs.stats.p1;
  assert.equal(st.buys.archer, 1); assert.equal(st.buys.foot, 1); assert.equal(st.elixirBuys, 1); assert.equal(st.elixirSpent, X.PRICE_ELIXIR.foot);
  assert.equal(st.spent, X.PRICE.horse + X.PRICE.archer + X.PRICE.cannon);
  assert.equal(st.firstLootBuyRound, 1, 'spent more than the start purse');
});

test('prices: the owner ladder (ADDENDUM 23/23b) foot 1 · grenadier 2 · horse 3 · archer 3 · cannon 4, the same in both currencies; bounty values', () => {
  const order = P => P.cannon > P.archer && P.archer >= P.horse && P.horse > P.grenadier && P.grenadier > P.foot && P.foot >= 1;
  assert.ok(order(X.PRICE));
  // design21 V2: the elixir card «Пехота ×2» costs 2 for SQUAD.foot = 2 figures — the same ladder per figure
  const perFig = {}; TR.TYPES.forEach(t => { perFig[t] = X.PRICE_ELIXIR[t] / ((X.SQUAD || {})[t] || 1); });
  assert.ok(order(perFig));
  TR.TYPES.forEach(t => assert.equal(perFig[t], X.PRICE[t], t));
  ['foot', 'horse', 'archer', 'gunner', 'cannon'].forEach(k => assert.ok(X.BOUNTY[k] >= 1, 'bounty ' + k));
  assert.ok(X.BOUNTY.cannon >= X.BOUNTY.gunner);
  assert.equal(TR.priceOf('archer', 'gold'), X.PRICE.archer); assert.equal(TR.priceOf('archer', 'elixir'), X.PRICE_ELIXIR.archer);
  assert.equal(TR.priceOf('archer'), X.PRICE.archer);
});

test('caps: units (mobile figures a side may buy up to) and cannons', () => {
  const rs = fresh(5);
  rs.purse.p1 = 200;
  while (!why(rs, { kind: 'buy', unit: 'foot' })) ok(rs, { kind: 'buy', unit: 'foot' });
  // V2 lineup: 12 mobile figures (5 foot) + 3 foot = CAPS.units 15 and CAPS.type.foot 8 at once — the per-type limit reports first
  assert.equal(why(rs, { kind: 'buy', unit: 'foot' }), 'typeCap');
  assert.equal(why(rs, { kind: 'buy', unit: 'horse', pay: 'elixir' }), rs.elixir.p1 < X.PRICE_ELIXIR.horse ? 'elixir' : 'cap');
  assert.equal(TR.unitsOf(rs, 'p1').filter(TR.mobile).length, X.CAPS.units);
  while (!why(rs, { kind: 'buy', unit: 'cannon' })) ok(rs, { kind: 'buy', unit: 'cannon' });
  assert.equal(why(rs, { kind: 'buy', unit: 'cannon' }), 'cannonCap');
  assert.equal(TR.unitsOf(rs, 'p1').filter(u => u.type === 'cannon').length, X.CAPS.cannons);
});

test('ADDENDUM 24: in a real-time battle troops are bought with elixir only (a gold buy → why pay; no pay = elixir)', () => {
  const rs = TR.create({ seed: 31, rt: true });
  rs.purse.p1 = 30; rs.elixir.p1 = 5;
  assert.equal(TR.check(rs, { kind: 'buy', unit: 'foot', pay: 'gold', side: 'p1' }), 'pay');
  assert.equal(TR.canBuy(rs, 'p2', 'foot', 'gold'), 'pay');
  assert.equal(TR.canBuy(rs, 'p1', 'foot', 'elixir'), null);
  const r = TR.apply(rs, { kind: 'buy', unit: 'foot', side: 'p1' });
  assert.ok(r.ok, r.why);
  const b = r.events.find(e => e.t === 'buy');
  assert.equal(b.pay, 'elixir'); assert.equal(rs.purse.p1, 30); assert.equal(rs.elixir.p1, 5 - X.PRICE_ELIXIR.foot);
  // the knob restores gold buys (comparison runs)
  X.BUY.gold = true;
  try { assert.equal(TR.check(rs, { kind: 'buy', unit: 'foot', pay: 'gold', side: 'p1' }), null); } finally { X.BUY.gold = false; }
});

test('design21 V2 squad card «Пехота ×2»: shop row.n, one buy lands SQUAD.foot figures on adjacent free cells, the caps bound it', () => {
  assert.deepEqual(X.SQUAD, { foot: 2 });
  const rs = TR.create({ seed: 41, rt: true });
  const row = TR.shop(rs, 'p1').find(r => r.unit === 'foot');
  assert.equal(row.n, 2); assert.equal(row.priceElixir, 2);
  assert.equal(TR.shop(rs, 'p1').find(r => r.unit === 'horse').n, 1);
  assert.equal(TR.squadN(rs, 'foot'), 2); assert.equal(TR.squadN(rs, 'archer'), 1);
  rs.elixir.p1 = 10;
  const foot0 = TR.unitsOf(rs, 'p1').filter(u => u.type === 'foot').length;
  const r = TR.apply(rs, { kind: 'buy', unit: 'foot', side: 'p1', x: 300, y: 175 });    // owner V10 set6: row 4 (y 175) — a free zone cell (row 3 centre now holds an arquebusier)
  assert.ok(r.ok, r.why);
  const b = r.events.find(e => e.t === 'buy');
  assert.equal(b.x, 300); assert.equal(b.y, 175);
  assert.equal(b.n, 2); assert.equal(b.ids.length, 2); assert.equal(b.ids[0], b.id);
  assert.equal(rs.elixir.p1, 10 - X.PRICE_ELIXIR.foot, 'one price for the whole squad');
  const [a, c] = b.ids.map(id => TR.unit(rs, id));
  assert.ok(a.x !== c.x || a.y !== c.y, 'two cells');
  assert.ok(Math.hypot(a.x - c.x, a.y - c.y) <= 75, 'adjacent cells');
  assert.equal(a.wing, c.wing, 'one lane');
  assert.equal(TR.unitsOf(rs, 'p1').filter(u => u.type === 'foot').length, foot0 + 2);
  // the caps: one figure short of CAPS.type.foot → the squad lands just one figure
  rs.elixir.p1 = 10;
  assert.ok(TR.apply(rs, { kind: 'buy', unit: 'foot', side: 'p1' }).ok);   // 7 foot + a squad of 2 → capped at 8 (one figure)
  assert.equal(TR.unitsOf(rs, 'p1').filter(u => u.type === 'foot').length, X.CAPS.type.foot);
  assert.equal(TR.check(rs, { kind: 'buy', unit: 'foot', side: 'p1' }), 'typeCap');
  // the unit cap: a full army buys nothing ('cap')
  assert.equal(TR.unitsOf(rs, 'p1').filter(TR.mobile).length, X.CAPS.units);
  assert.equal(TR.check(rs, { kind: 'buy', unit: 'horse', side: 'p1' }), 'cap');
  // a turn game (no rt) keeps one figure per buy
  assert.equal(TR.squadN(fresh(2), 'foot'), 1);
});
