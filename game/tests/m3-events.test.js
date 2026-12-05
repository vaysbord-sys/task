/* V3 "Brawl" — Mayhem events: telegraph, zones, each kind's rules, the no-dead-end lift, balanced tile selection
 * (docs/V3-mechanics.md §8, §14.4, §14.12, §14.13) */
'use strict';
const test0 = require('node:test');
// round 5 switched natural events and spells off by data flag (COMBAT_M3.WX.off / SPELL.off); each test here turns them
// back on so their dormant code stays covered, and restores the shipped defaults after
const test = function (name, fn) {
  return test0(name, function (t) {
    const C = CM, done = function () { C.WX.off = true; C.SPELL.off = false; };
    C.WX.off = false; C.SPELL.off = false;
    let r; try { r = fn(t); } catch (e) { done(); throw e; }
    if (r && typeof r.then === 'function') return r.then(function (v) { done(); return v; }, function (e) { done(); throw e; });
    done(); return r;
  });
};
const assert = require('node:assert');
require('./m3-helpers.js').CM.SPELL.woundOnly = false;   // round 7: spells are wound-only by default; the per-army effects stay covered here
const { BC, E, CM, mk, at, phase, zone, idx, quietMove } = require('./m3-helpers.js');

const KA = { sq: 'a1', cls: 'K' }, KH = { sq: 'h8', cls: 'K' };
function land(s, kind, sqs, dir) {
  s.m3.pending = { kind, tiles: sqs.map(idx).sort(function (a, b) { return a - b; }), dir: dir || null, landsAt: s.ply, slot: 0 };
  const env = { ev: [] };
  E._.m3Land(s, env);
  return env.ev;
}
function rank(r) { return 'abcdefgh'.split('').map(function (f) { return f + r; }); }
function movesFrom(s, sq) { return E.legalActions(s).filter(function (a) { return a.from === sq; }); }

test('m3 §14.12: a slot telegraphs for 2 plies, then lands at the boundary of landsAt', function () {
  let s = mk({ p1: [KA, { sq: 'c4', cls: 'N' }, { sq: 'd4', cls: 'P' }, { sq: 'e4', cls: 'P' }], p2: [KH, { sq: 'c5', cls: 'N' }, { sq: 'd5', cls: 'P' }, { sq: 'e5', cls: 'P' }] }, { clock: null });
  const M0 = CM.PHASE_PLY.mayhem;                  // round 4: Mayhem at 0:58 of a 4:00 match = ply 39
  s.m3.deck = ['fog'];                             // round 4: the first slot draws from the deck (no Downpour); fix it to fog
  for (let k = 0; k < M0; k++) s = E.apply(s, quietMove(s)).state;
  const pd = E.m3.pending(s);
  assert.ok(pd && pd.kind === 'fog' && pd.landsAt === M0 + 2 && pd.plies === 2);
  assert.ok(pd.tiles.every(function (t) { return s.m3.cell[idx(t)] & 8; }), 'telegraphed tiles are flagged');
  assert.strictEqual(s.m3.zones.length, 0);
  s = E.apply(s, quietMove(s)).state;
  assert.strictEqual(E.m3.pending(s).plies, 1); assert.strictEqual(s.m3.zones.length, 0);
  const r = E.apply(s, quietMove(s));
  s = r.state;
  assert.strictEqual(E.m3.pending(s), null);
  assert.deepStrictEqual(E.m3.zones(s).map(function (z) { return [z.kind, z.left, z.turns]; }), [['fog', 4, 2]]);
  assert.ok(r.events.some(function (e) { return e.t === 'm3wx' && e.kind === 'fog'; }));
  for (let k = 0; k < 4; k++) s = E.apply(s, quietMove(s)).state;
  assert.strictEqual(s.m3.zones.length, 0, 'a zone lasts 4 plies');
});

test('m3 §14.12 (round 4): a storm zone mires (−2 A and D) but never pins — the piece may leave and moves in on a kill', function () {
  const s = phase(mk({ p1: [{ sq: 'e3', cls: 'K' }, { sq: 'd4', cls: 'R' }, { sq: 'c1', cls: 'R' }], p2: [KH, { sq: 'd5', cls: 'N', hp: 1 }, { sq: 'd8', cls: 'B' }, { sq: 'a4', cls: 'P' }] }), 'mayhem');
  zone(s, 'storm', ['c3', 'd3', 'e3', 'c4', 'd4', 'e4', 'c5', 'd5', 'e5']);
  assert.ok(movesFrom(s, 'd4').some(function (a) { return a.type === 'move' && a.to === 'h4'; }), 'a mired piece can still move out');
  assert.ok(movesFrom(s, 'c1').some(function (a) { return a.to === 'c4'; }), 'pieces may enter');
  const c = E._.combatCtx3(s, idx('d4'), idx('d5'), {});
  assert.deepStrictEqual([c.atkMod, c.defMod], [-2, -2]);
  assert.strictEqual(E.m3.statusOf(s, 'd4').mired, true);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', faces: [20, 1] });
  assert.ok(!at(r.state, 'd4')); assert.strictEqual(at(r.state, 'd5').cls, 'R', 'round 4: a mired attacker moves in on a kill');
});

test('m3 §14.12: Thunderstorm — one bolt per side on its most valuable non-King piece inside, floor 1', function () {
  const s = phase(mk({ p1: [{ sq: 'e3', cls: 'K' }, { sq: 'c3', cls: 'R' }, { sq: 'd3', cls: 'N' }], p2: [KH, { sq: 'e5', cls: 'Q' }, { sq: 'd5', cls: 'P' }] }), 'mayhem');
  const ev = land(s, 'storm', ['c3', 'd3', 'e3', 'c4', 'd4', 'e4', 'c5', 'd5', 'e5']);
  assert.strictEqual(at(s, 'c3').hp, 1); assert.strictEqual(at(s, 'e5').hp, 1);
  assert.strictEqual(at(s, 'd3').hp, 2); assert.strictEqual(at(s, 'd5').hp, 2); assert.strictEqual(at(s, 'e3').hp, 2, 'the King is immune (2 HP: owner round 2)');
  const wx = ev.find(function (e) { return e.t === 'm3wx'; });
  assert.strictEqual(wx.hits.filter(function (h) { return h.effect === 'bolt'; }).length, 2);
  const t = phase(mk({ p1: [KA, { sq: 'c3', cls: 'R', hp: 1 }], p2: [KH, { sq: 'e5', cls: 'P' }] }), 'mayhem');
  land(t, 'storm', ['c3', 'd3', 'e3', 'c4', 'd4', 'e4', 'c5', 'd5', 'e5']);
  assert.strictEqual(at(t, 'c3').hp, 1, 'events never kill');
});

test('m3 round 4: no Earthquake and no Downpour — every slot is weather from the deck, events never daze a piece', function () {
  assert.deepStrictEqual(CM.WX.deck.slice().sort(), ['fog', 'gale', 'storm', 'tsunami']);
  assert.strictEqual(E.m3.candidates('quake').length, 0); assert.strictEqual(E.m3.candidates('rain').length, 0);
  let s = mk({ p1: [KA, { sq: 'c4', cls: 'N' }, { sq: 'd4', cls: 'P' }, { sq: 'e4', cls: 'P' }], p2: [KH, { sq: 'c5', cls: 'N' }, { sq: 'd5', cls: 'P' }, { sq: 'e5', cls: 'P' }] }, { clock: null });
  for (let k = 0; k < CM.MATCH_PLY && !s.over; k++) s = E.apply(s, quietMove(s)).state;
  assert.ok(s.m3.fired.length >= 6, 'events keep coming: ' + s.m3.fired.length);
  assert.ok(s.m3.fired.every(function (f) { return !f.kind || CM.WX.deck.indexOf(f.kind) >= 0; }));
  const t = phase(mk({ p1: [{ sq: 'e3', cls: 'K' }, { sq: 'c3', cls: 'R' }], p2: [KH, { sq: 'e5', cls: 'P' }] }), 'mayhem');
  land(t, 'storm', ['c3', 'd3', 'e3', 'c4', 'd4', 'e4', 'c5', 'd5', 'e5']);
  assert.strictEqual(at(t, 'c3').hp, 1);
  assert.ok(!E.m3.statusOf(t, 'c3').daze && movesFrom(t, 'c3').some(function (a) { return a.type === 'move'; }), 'a bolt never stops a piece from moving');
});

test('m3 §14.12: Hurricane — pushes 1 downwind from the downwind end; skips occupied, edge, water and any push that gives check', function () {
  const s = phase(mk({ p1: [KA, { sq: 'a4', cls: 'N' }, { sq: 'd4', cls: 'P' }], p2: [KH, { sq: 'c4', cls: 'N' }, { sq: 'h4', cls: 'R' }, { sq: 'g4', cls: 'B' }] }), 'mayhem');
  land(s, 'gale', rank(4), 'e');
  assert.strictEqual(at(s, 'h4').cls, 'R', 'the edge piece stays');
  assert.strictEqual(at(s, 'g4').cls, 'B', 'blocked by the rook (occupied after earlier pushes)');
  assert.strictEqual(at(s, 'e4').cls, 'P'); assert.strictEqual(at(s, 'd4').cls, 'N'); assert.strictEqual(at(s, 'b4').cls, 'N');
  assert.strictEqual(at(s, 'b4').side, 'p1');
  // the check rule: the pawn on e4 shields e1 from the rook on e8
  const c = phase(mk({ p1: [{ sq: 'e1', cls: 'K' }, { sq: 'e4', cls: 'P' }, { sq: 'b4', cls: 'N' }], p2: [{ sq: 'a8', cls: 'K' }, { sq: 'e8', cls: 'R' }] }), 'mayhem');
  land(c, 'gale', rank(4), 'e');
  assert.strictEqual(at(c, 'e4').cls, 'P', 'a push that would give check is skipped');
  assert.strictEqual(at(c, 'c4').cls, 'N');
  // water: the push is skipped
  const w = phase(mk({ p1: [KA, { sq: 'f3', cls: 'N' }], p2: [KH, { sq: 'b8', cls: 'P' }] }), 'mayhem');
  zone(w, 'tsunami', ['g2', 'h2', 'g3', 'h3', 'g4', 'h4', 'g5', 'h5']);
  land(w, 'gale', rank(3), 'e');
  assert.strictEqual(at(w, 'f3').cls, 'N');
  assert.ok(E.m3.candidates('gale').length === 8);
});

test('m3 §14.12: Tsunami — water blocks sliders, knights jump but never land in it, pieces inside may only move out', function () {
  const s = phase(mk({ p1: [{ sq: 'e1', cls: 'K' }, { sq: 'c3', cls: 'R' }, { sq: 'c4', cls: 'N' }, { sq: 'b4', cls: 'B' }, { sq: 'a7', cls: 'R' }], p2: [KH, { sq: 'a2', cls: 'P' }, { sq: 'd6', cls: 'N' }] }), 'mayhem');
  zone(s, 'tsunami', ['a2', 'b2', 'a3', 'b3', 'a4', 'b4', 'a5', 'b5']);
  const to = function (sq) { return movesFrom(s, sq).map(function (a) { return a.to; }); };
  assert.ok(to('c3').indexOf('b3') < 0 && to('c3').indexOf('a3') < 0, 'a rook cannot enter or slide through');
  assert.ok(to('a7').indexOf('a6') >= 0 && to('a7').indexOf('a5') < 0 && to('a7').indexOf('a2') < 0);
  assert.ok(to('c4').indexOf('b6') >= 0, 'a knight still jumps past the water');
  assert.ok(['a3', 'a5', 'b2'].every(function (x) { return to('c4').indexOf(x) < 0; }), 'but cannot land in it');
  assert.deepStrictEqual(movesFrom(s, 'b4').map(function (a) { return a.type; }).filter(function (t) { return t !== 'move'; }), [], 'no attack, rob or recruit from inside');
  assert.ok(to('b4').indexOf('c5') >= 0 && to('b4').indexOf('a5') < 0, 'may only move out');
  assert.strictEqual(E.m3.statusOf(s, 'b4').water, true);
  s.players.p1.m3.gold = 20;
  assert.strictEqual(E.m3.canDrop(s, 'N', 'b3').why, 'event');
});

test('m3 §14.12: Fog of War — −3 A when the actor or the target stands in fog; no Volley into or out of fog', function () {
  const s = phase(mk({ p1: [KA, { sq: 'c3', cls: 'B' }, { sq: 'd2', cls: 'R' }], p2: [KH, { sq: 'e5', cls: 'N' }, { sq: 'd7', cls: 'P' }] }), 'mayhem');
  assert.strictEqual(E.m3.skillReady(s, 'c3', 'e5'), 'volley');
  zone(s, 'fog', ['d4', 'e4', 'f4', 'd5', 'e5', 'f5', 'd6', 'e6', 'f6']);
  assert.strictEqual(E.m3.skillReady(s, 'c3', 'e5'), null);
  assert.strictEqual(E._.combatCtx3(s, idx('c3'), idx('e5'), {}).atkMod, -3);
  assert.strictEqual(E._.combatCtx3(s, idx('d2'), idx('d7'), {}).atkMod, 0, 'outside fog: nothing');
});

test('m3 §14.12: zones never overlap, at most 2 at once; instant events still fire', function () {
  const s = phase(mk(null), 'mayhem');
  zone(s, 'rain', ['d3', 'c4', 'd4', 'e4', 'd5']);
  const p = E.m3.pickTiles(s, 'fog', false);
  if (p) assert.ok(p.tiles.every(function (t) { return !(s.m3.cell[t] & 15); }));
  s.m3.pending = { kind: 'storm', tiles: [idx('f5'), idx('f6')], dir: null, landsAt: 99, slot: 1 };
  E._.m3Cells(s);
  for (let n = 0; n < 20; n++) {
    const q = E.m3.pickTiles(s, 'fog', false);
    if (q) assert.ok(q.tiles.every(function (t) { return !(s.m3.cell[t] & 15); }), 'telegraphed tiles are avoided too');
  }
  s.m3.pending = null;
  zone(s, 'fog', ['b6', 'c6', 'd6', 'b7', 'c7', 'd7']);
  assert.strictEqual(E.m3.pickTiles(s, 'rain'), null, 'two zones are active');
  assert.strictEqual(E.m3.pickTiles(s, 'tsunami'), null);
});

test('m3 §8.1 rule 5: no dead ends — a side with no legal action because of statuses has them lifted for the turn', function () {
  let s = phase(mk({ p1: [KA, { sq: 'c2', cls: 'P' }], p2: [KH, { sq: 'g8', cls: 'N' }, { sq: 'g7', cls: 'P' }, { sq: 'h7', cls: 'P' }] }, { armies: { p1: 'maurya', p2: 'china' } }), 'brawl');
  s.players.p1.m3.spell = 1;
  s = E.apply(s, { type: 'spell', at: 'g7' }).state;
  assert.strictEqual(at(s, 'g8').m3.st.bound, true);
  const r = E.apply(s, { type: 'move', from: 'c2', to: 'c3' });
  s = r.state;
  assert.ok(r.events.some(function (e) { return e.t === 'm3lift' && e.side === 'p2'; }));
  assert.strictEqual(at(s, 'g8').m3.st.bound, false);
  assert.ok(E.legalActions(s).some(function (a) { return a.from === 'g8' && a.type === 'move'; }));
  // with any legal action left, nothing is lifted
  let t = phase(mk({ p1: [KA, { sq: 'c2', cls: 'P' }], p2: [{ sq: 'e8', cls: 'K' }, { sq: 'g8', cls: 'N' }, { sq: 'g7', cls: 'P' }] }, { armies: { p1: 'maurya', p2: 'china' } }), 'brawl');
  t.players.p1.m3.spell = 1;
  t = E.apply(t, { type: 'spell', at: 'g7' }).state;
  const r2 = E.apply(t, { type: 'move', from: 'c2', to: 'c3' });
  assert.ok(!r2.events.some(function (e) { return e.t === 'm3lift'; }));
  assert.strictEqual(at(r2.state, 'g8').m3.st.bound, true);
});

test('m3 §14.13: fairness — over 500 seeded random midgame boards both sides are in every pick, imb ≤ best + 1, mean (a − b) within ±0.5', function () {
  const rnd = BC.rng.mulberry32(20261204), KINDS = ['storm', 'fog', 'gale', 'tsunami']   // round 4: no rain, no quake;
  const CLS = ['P', 'P', 'P', 'P', 'N', 'B', 'R', 'Q'];
  let sum = 0, n = 0, fb = 0, skip = 0;
  for (let g = 0; g < 500; g++) {
    const used = {}, setup = { p1: [], p2: [] };
    const free = function (lo, hi) { for (;;) { const i = Math.floor(rnd() * 64), r = i >> 3; if (!used[i] && r >= lo && r <= hi) { used[i] = 1; return i; } } };
    const sqName = function (i) { return 'abcdefgh'[i & 7] + ((i >> 3) + 1); };
    setup.p1.push({ sq: sqName(free(0, 2)), cls: 'K' }); setup.p2.push({ sq: sqName(free(5, 7)), cls: 'K' });
    ['p1', 'p2'].forEach(function (side) {
      const cnt = 5 + Math.floor(rnd() * 8);
      for (let k = 0; k < cnt; k++) {
        const cls = CLS[Math.floor(rnd() * CLS.length)];
        setup[side].push({ sq: sqName(cls === 'P' ? free(1, 6) : free(0, 7)), cls, wins: Math.floor(rnd() * 4), promoted3: true, hp: rnd() < 0.3 ? 1 : undefined });
      }
    });
    const s = phase(mk(setup, { seed: 1000 + g }), 'mayhem');
    KINDS.forEach(function (kind) {
      const p = E.m3.pickTiles(s, kind, false);
      if (!p) { skip++; return; }
      if (p.fallback) { fb++; assert.ok(E.m3.candidates(kind)[p.index].sym, 'the fallback is 180°-symmetric'); return; }
      const c = E.m3.countFootprint(s, kind, p.index);
      assert.ok(c.na > 0 && c.nb > 0, kind + ' board ' + g + ': both sides present');
      assert.ok(p.imb <= p.best + 1 + 1e-9, kind + ' board ' + g + ': imb ≤ best + 1');
      sum += p.a - p.b; n++;
    });
  }
  assert.ok(n > 1600, 'most picks are regular (n=' + n + ', fallback ' + fb + ', skipped ' + skip + ')');
  assert.ok(Math.abs(sum / n) <= 0.5, 'mean signed (a − b) = ' + (sum / n).toFixed(3));
});
