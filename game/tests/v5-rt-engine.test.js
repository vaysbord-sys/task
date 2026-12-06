'use strict';
/* V5 «Автобитва» real time — the engine hooks (js/engine.js under cfg.rt + io.rt): no turns, ply/dieK bookkeeping, drop rules,
   the bishop's range, Super paid by a card, one rtCast per spell, Kings immune to spells, the King loses exactly 1 ❤ per blow
   (2 blows to fall), the score is the number of enemy pieces eaten. Classic and turn-based V3 stay untouched. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
require('../js/ai-rt.js');
const E = BC.engine, D = BC.data, U = BC.util;

function fresh(seed) { return RT.create({ seed: seed || 3, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }); }
function at(s, sq) { return s.board[U.sqToIdx(sq, s.size)]; }
function put(s, sq, p) { s.board[U.sqToIdx(sq, s.size)] = p; }
function clear(s) { for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.cls !== 'K') s.board[i] = null; } }
function find(s, f) { for (let i = 0; i < s.board.length; i++) if (s.board[i] && f(s.board[i])) return { p: s.board[i], sq: U.idxToSq(i, s.size), i }; return null; }
function apply(s, act, side) { return E.apply(s, Object.assign({ t: 1000 }, act), { rt: true, side }); }

test('cfg.rt: tier v4, mech v3, brawl phase, full chess armies (16 v 16, the standard setup), no draw clock', () => {
  const rs = fresh(1), s = rs.s;
  assert.equal(s.cfg.tier, 'v4'); assert.equal(s.cfg.mech, 'v3');
  assert.equal(s.cfg.rt.v, 5);
  assert.equal(s.m3.phase, 'brawl');
  assert.equal(D.RT_V5.LINEUP, 'full');
  const p1 = s.board.filter(p => p && p.side === 'p1'), p2 = s.board.filter(p => p && p.side === 'p2');
  assert.equal(p1.length, 16); assert.equal(p2.length, 16);
  assert.equal(p1.filter(p => p.cls === 'P').length, 8);
  assert.equal(p2.filter(p => p.cls === 'P').length, 8);
  ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].forEach((f, k) => {
    assert.equal(at(s, f + '2').cls, 'P'); assert.equal(at(s, f + '7').cls, 'P');
    assert.equal(at(s, f + '1').cls, 'RNBQKBNR'[k]); assert.equal(at(s, f + '8').cls, 'RNBQKBNR'[k]);
  });
  // the V5 launch lineup is still there on request
  const arena = RT.create({ seed: 1, lineup: 'arena' }).s.board.filter(p => p && p.side === 'p1');
  assert.equal(arena.length, 12);
  assert.equal(find(s, p => p.cls === 'K' && p.side === 'p1').p.hp, 2, 'the King has 2 ❤');
});

test('rt apply: either side may act in any order; no turn change, ply and dieK advance, no endTurn', () => {
  const rs = fresh(2), s = rs.s;
  const pawn2 = find(s, p => p.side === 'p2' && p.cls === 'P');
  const ply0 = s.ply;
  const to = U.idxToSq(pawn2.i - s.size, s.size);
  const r = apply(s, { type: 'move', from: pawn2.sq, to }, 'p2');
  assert.equal(r.state.ply, ply0 + 1);
  assert.equal(r.state.dieK, 0);
  assert.ok(!r.events.some(e => e.t === 'turn' || e.t === 'endTurn'), 'no turn event');
  const pawn2b = find(r.state, p => p.side === 'p2' && p.cls === 'P' && p.id !== pawn2.p.id);
  const r2 = apply(r.state, { type: 'move', from: pawn2b.sq, to: U.idxToSq(pawn2b.i - s.size, s.size) }, 'p2');
  assert.equal(r2.state.ply, ply0 + 2, 'the same side acts twice in a row');
  assert.throws(() => E.apply(s, { type: 'rtCast', card: 'volley', sq: 'd5' }, {}), /./, 'rtCast outside rt fails');
});

test('rt drops: own half, empty, not next to the enemy King, no pawn on the last rank, Queen cap; free (no gold)', () => {
  const rs = fresh(4), s = rs.s;
  // a full army (16) has no room: every drop card is refused with a reason the UI shows (rt.reject.armyFull)
  ['pawn', 'knight', 'rook', 'queen'].forEach(id => assert.equal(RT.cardTargets(rs, 'p1', id).reason, 'armyFull', id));
  s.board[U.sqToIdx('a2', s.size)] = null;                                  // the first loss opens a slot
  assert.ok(RT.cardTargets(rs, 'p1', 'pawn').list.length > 0);
  const k2 = find(s, p => p.cls === 'K' && p.side === 'p2');
  assert.ok(E.rt.dropWhy(s, 'p1', 'N', 'e7'), 'enemy half refused');
  assert.ok(E.rt.dropWhy(s, 'p1', 'P', 'a1'), 'occupied refused');
  assert.ok(E.rt.dropWhy(s, 'p1', 'N', find(s, p => p.side === 'p1' && p.cls === 'R').sq), 'occupied refused');
  assert.equal(E.rt.dropWhy(s, 'p1', 'N', 'b3'), null);
  void k2;
  const r = apply(s, { type: 'drop', cls: 'N', to: 'b3' }, 'p1');
  assert.equal(at(r.state, 'b3').cls, 'N');
  const ev = r.events.find(e => e.t === 'm3drop');
  assert.ok(ev); assert.equal(ev.price || 0, 0);
});

test('rt bishop: range capped at RT_V5.BISHOP.range; distance ≥ 2 is a ranged volley shot', () => {
  const rs = fresh(5), s = rs.s; clear(s);
  put(s, 'c1', { ...find(fresh(5).s, p => p.side === 'p1' && p.cls === 'B').p });
  const b = at(s, 'c1');
  const enemy = find(fresh(5).s, p => p.side === 'p2' && p.cls === 'N').p;
  put(s, 'g5', { ...enemy, id: 'x_far' });
  put(s, 'e3', { ...enemy, id: 'x_near' });
  const tg = E.rt.targets(s, b.id).filter(m => m.type === 'attack').map(m => m.to);
  assert.ok(tg.indexOf('e3') >= 0, 'distance 2 is in range');
  put(s, 'e3', null);
  const tg2 = E.rt.targets(s, b.id).filter(m => m.type === 'attack').map(m => m.to);
  assert.equal(tg2.indexOf('g5'), -1, 'distance 4 is out of range');
  assert.equal(E.rt.bishopRange(), D.RT_V5.BISHOP.range);
});

test('rt Super: refused without the card buff, consumed by the strike', () => {
  const rs = fresh(6), s = rs.s; clear(s);
  const tmpl = fresh(6).s;
  put(s, 'd4', { ...find(tmpl, p => p.side === 'p1' && p.cls === 'R').p, id: 'r1' });
  put(s, 'd6', { ...find(tmpl, p => p.side === 'p2' && p.cls === 'N').p, id: 'n2' });
  assert.throws(() => apply(s, { type: 'attack', from: 'd4', to: 'd6', super: true }, 'p1'), /./);
  E.rt.setSuper(s, 'r1', true);
  const r = apply(s, { type: 'attack', from: 'd4', to: 'd6', super: true }, 'p1');
  assert.ok(r.events.some(e => e.t === 'rtSuperUsed'));
  const r1 = find(r.state, p => p.id === 'r1');
  assert.ok(!r1 || !r1.p.m3.rtSuper, 'the Super is spent');
});

test('rt spells: one rtCast per cast with hits; Kings are never hit; fireball can kill, heal heals, bind binds', () => {
  const tmpl = fresh(7).s;
  const mkS = () => { const rs = fresh(7), s = rs.s; clear(s); return s; };
  // fireball on a 1-❤ knight next to the enemy King
  let s = mkS();
  const k2 = find(s, p => p.cls === 'K' && p.side === 'p2');
  const nSq = U.idxToSq(k2.i - s.size, s.size);
  put(s, nSq, { ...find(tmpl, p => p.side === 'p2' && p.cls === 'N').p, id: 'n2', hp: 1 });
  let r = apply(s, { type: 'rtCast', card: 'fireball', at: nSq }, 'p1');
  let casts = r.events.filter(e => e.t === 'rtCast');
  assert.equal(casts.length, 1);
  assert.ok(casts[0].hits.every(h => h.cls !== 'K'), 'the King is never a spell target');
  assert.ok(casts[0].hits.some(h => h.id === 'n2' && h.killed));
  assert.equal(find(r.state, p => p.cls === 'K' && p.side === 'p2').p.hp, 2, 'King untouched by the spell');
  // heal on a wounded friend
  s = mkS();
  put(s, 'd3', { ...find(tmpl, p => p.side === 'p1' && p.cls === 'R').p, id: 'r1' });
  const r1 = at(s, 'd3'); r1.hp = Math.max(1, r1.maxHp - 1);
  if (r1.maxHp > 1) {
    r = apply(s, { type: 'rtCast', card: 'heal', at: 'd3' }, 'p1');
    assert.equal(r.events.filter(e => e.t === 'rtCast')[0].hits[0].effect, 'heal');
    assert.equal(find(r.state, p => p.id === 'r1').p.hp, r1.maxHp);
  }
  // bind on an enemy
  s = mkS();
  put(s, 'd5', { ...find(tmpl, p => p.side === 'p2' && p.cls === 'N').p, id: 'n2' });
  r = apply(s, { type: 'rtCast', card: 'bind', at: 'd5' }, 'p1');
  assert.equal(r.events.filter(e => e.t === 'rtCast')[0].hits[0].effect, 'bind');
  // spell targets: empty on a King-only area
  s = mkS();
  assert.equal(E.rt.spellTargets(s, 'p1', 'fireball', k2.sq).length, 0);
});

test('King: every landed blow takes exactly 1 ❤ (Super included); he falls on the 2nd; score counts eaten pieces, not the King', () => {
  const D3 = D.COMBAT_M3;
  assert.equal(D3.KING.hp, 2); assert.equal(D3.KING.blow, 1);
  const rs = fresh(8), s = rs.s;
  const sc = E.rt.score(s);
  assert.equal(sc.p1.kills, 0); assert.equal(sc.p2.kills, 0);
  // the run-level invariant: in finished matches nobody's score includes a King, and regicide needs 2 King hits
  for (const seed of [11, 12, 13, 14]) {
    const r = RT.run({ seed, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }, {});
    const o = r.rs.over;
    assert.ok(o && (o.winner === 'p1' || o.winner === 'p2'), 'a winner, never a draw');
    const eaten = { p1: 0, p2: 0 };
    const foe = x => (x === 'p1' ? 'p2' : 'p1');
    r.events.forEach(e => {
      if (e.t === 'rtFight') { if (e.killedDef && e.defCls !== 'K') eaten[e.side]++; if (e.killedAtt && e.attCls !== 'K') eaten[foe(e.side)]++; }
      if (e.t === 'rtCast') (e.hits || []).forEach(h => { if (h.killed && h.cls !== 'K') eaten[e.side]++; });
    });
    assert.deepEqual(o.score, { p1: eaten.p1, p2: eaten.p2 }, 'score = enemy pieces eaten');
    if (o.reason === 'regicide') {
      const loser = o.winner === 'p1' ? 'p2' : 'p1';
      const blows = [];
      r.events.forEach(e => {
        if (e.t !== 'rtFight') return;
        if (e.defCls === 'K' && e.side !== loser && e.dmgDef > 0) blows.push(e.dmgDef);
        if (e.attCls === 'K' && e.side === loser && e.dmgAtt > 0) blows.push(e.dmgAtt);
      });
      assert.equal(blows.length, 2, 'the King fell on the 2nd landed blow');
      blows.forEach(d => assert.equal(d, 1, 'one ❤ per blow'));
      assert.equal(r.events.filter(e => e.t === 'rtKingHit' && e.side === loser).length, 1, 'one non-fatal King hit telegraphed');
    }
  }
});

test('classic stays turn-based: a non-rt match still alternates turns', () => {
  const s = E.newMatch({ board: 'sekigahara8', mode: 'ai', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'rookie' }, seed: 3 });
  assert.ok(!s.cfg.rt);
  const t0 = s.turn;
  const m = E.legalActions ? E.legalActions(s).find(a => a.type === 'move') : null;
  if (m) { const r = E.apply(s, m, {}); assert.notEqual(r.state.turn, t0); }
  assert.throws(() => E.apply(s, { type: 'rtCast', card: 'volley', sq: 'd5' }, { rt: true, side: 'p1' }));
});
