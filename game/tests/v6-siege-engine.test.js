'use strict';
/* «Осада» / Siege V7 — the engine side (js/engine.js under cfg.rt.siege): the lineup is a static King on e1 / e8 and two plain
   rooks on a1 / h1 (a8 / h8); the rooks move, capture, take normal HP, rank up and promote like any rook (no tower field, no
   sgTower / sgKeep lines, no ring, no static rook); exact odds agree with the rolled outcomes; a pawn may land on rank 1 in
   Siege only; the old tower code in engine.js stays harmless (no TOWER knob needed); a V5 state carries no tower field. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
require('../js/ai-rt.js');
const SG = require('../js/siege.js').siege;
require('../js/ai-siege.js');
const E = BC.engine, D = BC.data, U = BC.util;

/** a Siege state whose lineup gets extra pieces: extra = {p1:[{sq,cls,hp?}], p2:[…]}; drop = squares of the base lineup to leave out */
function withSetup(extra, seed, drop) {
  const orig = D.siegeLineup;
  D.siegeLineup = () => {
    const o = orig();
    ['p1', 'p2'].forEach(sd => { o[sd] = o[sd].filter(x => !(drop || []).includes(x.sq)).concat((extra && extra[sd]) || []); });
    return o;
  };
  try { return SG.create({ seed: seed || 3 }); } finally { D.siegeLineup = orig; }
}
const I = (s, sq) => U.sqToIdx(sq, s.size);
const at = (s, sq) => s.board[I(s, sq)];
const attack = (s, from, to, side) => E.apply(s, { type: 'attack', from, to, t: 1000 }, { rt: true, side });
const combat = r => r.events.find(e => e.t === 'combat');
const sgLines = c => ['att', 'def'].flatMap(k => (c.lines[k] || []).map(l => l.kind || '')).filter(k => /^sg/.test(k));

test('lineup: King e1 / e8 and plain rooks a1 / h1 / a8 / h8 (6 pieces) — no tower field, normal rook HP, each rook a reserve unit', () => {
  const rs = SG.create({ seed: 1 }), s = rs.s;
  assert.deepEqual(s.board.filter(Boolean).map(p => p.id).sort(), ['p1-a1', 'p1-e1', 'p1-h1', 'p2-a8', 'p2-e8', 'p2-h8']);
  const plain = E.newMatch({ board: 'sekigahara8', tier: 'v4', mech: 'v3', mode: 'ai', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: null }, human: ['p1', 'p2'], seed: 1 });
  const rookHp = plain.board.find(p => p && p.cls === 'R').maxHp;
  ['a1', 'h1', 'a8', 'h8'].forEach(sq => {
    const p = at(s, sq);
    assert.equal(p.cls, 'R'); assert.ok(!p.tower, sq + ' is not a tower');
    assert.equal(p.hp, rookHp); assert.equal(p.maxHp, rookHp);
    assert.ok(rs.deployed[p.id], sq + ' is backed by a reserve unit');
    assert.equal(SG.isStatic(rs, p.id), false);
  });
  assert.equal(at(s, 'e1').cls, 'K'); assert.equal(at(s, 'e1').hp, 2); assert.equal(SG.isStatic(rs, 'p1-e1'), true);
  assert.equal(s.cfg.rt.siege, true); assert.equal(s.cfg.rt.v, 6);
  assert.deepEqual(SG.towers(rs), [], 'no towers any more');
  assert.equal(D.SIEGE_V6.TOWER, undefined, 'the TOWER knob is gone');
  assert.ok(!('keep' in SG.king(rs, 'p1')), 'no keep bonus');
});

test('the rooks move like rooks: the open a-file up to the enemy rook, rank 1 up to the King, blocked by pieces, never a diagonal', () => {
  let s = SG.create({ seed: 2 }).s;
  const tg = E.rt.targets(s, I(s, 'a1'));
  assert.deepEqual(tg.filter(m => m.type === 'move').map(m => m.to).sort(), ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'b1', 'c1', 'd1']);
  assert.deepEqual(tg.filter(m => m.type === 'attack').map(m => m.to), ['a8']);
  assert.deepEqual(E.rt.targets(s, I(s, 'h8')).filter(m => m.type === 'attack').map(m => m.to), ['h1']);
  // a blocker on a3 stops the file; an enemy on b2 (diagonal) is never in reach
  s = withSetup({ p1: [{ sq: 'a3', cls: 'P' }], p2: [{ sq: 'b2', cls: 'N' }] }).s;
  const t2 = E.rt.targets(s, I(s, 'a1')).map(m => m.to);
  assert.ok(t2.includes('a2') && !t2.includes('a3') && !t2.includes('a4'), t2.join(','));
  assert.ok(!t2.includes('b2'), 'no diagonal reach');
  // the Siege attack map (deploy rule, brains) agrees: a1 covers the file and the rank, not b2
  const rs = withSetup({ p2: [{ sq: 'b2', cls: 'N' }] }, 4, ['a8']);
  const M = SG.attacked(rs, 'p1');
  ['a2', 'a5', 'a8', 'b1', 'd1'].forEach(sq => assert.equal(M[I(rs.s, sq)], 1, sq));
  assert.equal(M[I(rs.s, 'b2')] ? 1 : 0, M[I(rs.s, 'b2')], 'b2 only if another piece covers it');
  assert.ok(!E.rt.targets(rs.s, I(rs.s, 'a1')).some(m => m.to === 'b2'));
});

test('a rook fight is an ordinary fight: no sgTower / sgKeep line, melee (the rook moves in on a K.O.), the rook can be hurt and fall', () => {
  let kos = 0, hurt = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rs = withSetup({ p2: [{ sq: 'a5', cls: 'P' }] }, seed);
    const r = attack(rs.s, 'a1', 'a5', 'p1'), c = combat(r), s2 = r.state;
    assert.deepEqual(sgLines(c), [], 'no Siege lines');
    assert.ok(!c.ranged, 'a rook strike is melee');
    if (c.killedDef) { kos++; assert.equal(at(s2, 'a5') && at(s2, 'a5').id, 'p1-a1', 'the rook moved in'); }
  }
  for (let seed = 1; seed <= 80; seed++) {
    const rs = withSetup({ p2: [{ sq: 'a5', cls: 'R' }] }, seed, ['a8']);
    const r = attack(rs.s, 'a5', 'a1', 'p2'), c = combat(r);
    assert.deepEqual(sgLines(c), []);
    if (c.dmgDef > 0) { hurt++; assert.ok(c.killedDef || at(r.state, 'a1').hp === at(rs.s, 'a1').maxHp - c.dmgDef, 'normal damage'); }
  }
  assert.ok(kos > 10 && hurt > 5, 'kos ' + kos + ' hurt ' + hurt);
});

test('no keep: the King never gets the sgKeep line, rooks up or not', () => {
  const rs = withSetup({ p2: [{ sq: 'd2', cls: 'P' }] }, 4);
  const od = E.odds(rs.s, 'd2', 'e1', {});
  assert.ok(!od.def.lines.some(l => l.kind === 'sgKeep'));
  const c = combat(attack(rs.s, 'd2', 'e1', 'p2'));
  assert.ok(!c.lines.def.some(l => l.kind === 'sgKeep'));
});

test('exact odds agree with the rolled outcomes (a rook strike, a blow on a rook)', () => {
  const N = 400;
  [['a1', 'a5', 'p1', { p2: [{ sq: 'a5', cls: 'P' }] }], ['b2', 'a1', 'p2', { p2: [{ sq: 'b2', cls: 'P' }] }]].forEach(([from, to, side, extra]) => {
    const od = E.odds(withSetup(extra, 1).s, from, to, {});
    let ko = 0, land = 0;
    for (let seed = 1; seed <= N; seed++) {
      const c = combat(attack(withSetup(extra, seed * 7 + 1).s, from, to, side));
      if (c.killedDef) ko++;
      if (c.dmgDef > 0) land++;
    }
    assert.ok(Math.abs(ko / N - od.ko) < 0.08, from + to + ' ko ' + ko / N + ' vs ' + od.ko);
    assert.ok(Math.abs(land / N - (od.ko + od.wound)) < 0.08, from + to + ' land ' + land / N + ' vs ' + (od.ko + od.wound));
  });
});

test('a rook ranks up and promotes like any piece (its 4th kill: rank, Legend, promotion offer)', () => {
  let kos = 0;
  for (let seed = 1; seed <= 60 && kos < 4; seed++) {
    const rs = withSetup({ p2: [{ sq: 'a5', cls: 'P', hp: 1 }] }, seed);
    at(rs.s, 'a1').m3.wins = 3;
    const r = attack(rs.s, 'a1', 'a5', 'p1'), c = combat(r);
    if (!c.killedDef) continue;
    kos++;
    const p = r.state.board.find(q => q && q.id === 'p1-a1');
    assert.ok(p.m3.rank >= 1, 'ranked up');
    assert.ok(r.events.some(e => e.t === 'm3rank'), 'm3rank');
    assert.ok(r.events.some(e => /^m3promo/.test(e.t)), 'a promotion offer / promotion');
    assert.ok(!p.tower);
  }
  assert.ok(kos >= 2, 'kos ' + kos);
});

test('the old tower code stays harmless: a forced p.tower piece still resolves without the TOWER knob', () => {
  const rs = withSetup({ p2: [{ sq: 'a4', cls: 'P' }] }, 6);
  const t = at(rs.s, 'a1'); t.tower = true;
  assert.doesNotThrow(() => E.rt.targets(rs.s, I(rs.s, 'a1')));
  assert.doesNotThrow(() => E.odds(rs.s, 'a1', 'a4', {}));
  assert.doesNotThrow(() => attack(rs.s, 'a1', 'a4', 'p1'));
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'p1-a1', to: 'a2' }), 'static', 'a forced tower is static');
});

test('a pawn may land on its own rank 1 in Siege, never in V5 (rtDropWhy → pawnRank)', () => {
  const s6 = SG.create({ seed: 5 }).s;
  assert.equal(E.rt.dropWhy(s6, 'p1', 'P', 'b1'), null);
  assert.equal(E.rt.dropWhy(s6, 'p2', 'P', 'b8'), null);
  const s5 = RT.create({ seed: 5 }).s;
  s5.board[I(s5, 'b1')] = null;
  assert.equal(E.rt.dropWhy(s5, 'p1', 'P', 'b1'), 'pawnRank');
});

test('a V5 state (RT.create) has no tower field anywhere and no Siege lines', () => {
  const rs = RT.create({ seed: 7, ai: { p1: null, p2: 'veteran' }, human: ['p1'] });
  rs.s.board.forEach(p => { if (p) assert.ok(!('tower' in p), p.id); });
  assert.ok(!rs.s.cfg.rt.siege);
  const r = RT.run({ seed: 7, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }, {}, 30000);
  r.events.filter(e => e.t === 'rtFight').forEach(e => {
    ['att', 'def'].forEach(k => (e.lines[k] || []).forEach(l => assert.ok(!/^sg/.test(l.kind || ''), l.kind)));
  });
  r.rs.s.board.forEach(p => { if (p) assert.ok(!('tower' in p)); });
});

test('reserveOf during the countdown shows the full reserve incl. the rook row (both rooks on the board); deploys are refused with count', () => {
  const rs = SG.create({ seed: 5, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] });
  assert.equal(rs.phase, 'count');
  const r = SG.reserveOf(rs, 'p1');
  assert.deepEqual(r.map(x => x.cls + x.n + ':' + x.cost + ':' + x.back.length), ['P8:1:0', 'N2:3:0', 'B2:3:0', 'R0:null:0', 'Q1:6:0']);
  assert.equal(D.SIEGE_V6.COST.R, 5);
  const st = SG.step(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'd3', seq: 1 }]);
  assert.ok(st.events.some(e => e.t === 'rtReject' && e.why === 'count'));
});

test('full runs: no piece is ever a tower, rooks leave their corners, no shot beats, no Siege fight lines', () => {
  let rookMoves = 0;
  for (let k = 0; k < 8; k++) {
    const r = SG.run({ seed: 1000 + k * 7919, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: 'realistic' }, null, { onStep: rs => {
      rs.s.board.forEach(p => { if (p) assert.ok(!p.tower, p.id); });
    } });
    r.events.forEach(e => {
      if (e.t === 'beatStart') { assert.ok(e.kind === 'move' || e.kind === 'fight', e.kind); if (/-(a|h)[18]$/.test(e.actor)) rookMoves++; }
      if (e.t === 'rtFight') ['att', 'def'].forEach(x => (e.lines[x] || []).forEach(l => assert.ok(!/^sg/.test(l.kind || ''), l.kind)));
      assert.ok(!/^sgTower|^sgKeep/.test(e.t), e.t);
    });
  }
  assert.ok(rookMoves > 8, 'rooks act ' + rookMoves);
});
