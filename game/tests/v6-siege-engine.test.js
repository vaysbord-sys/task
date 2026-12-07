'use strict';
/* V6 «Осада» / Siege — the engine hooks (js/engine.js under cfg.rt.siege): the lineup (King + 2 towers a side), towers never
   move and shoot up to 3 squares with +2 (sgTower), a tower loses exactly 1 per landed blow and a backfire on a tower shot is a
   miss, the King's keep (KING.keepDef) while a tower stands, exact odds agree with the rolled outcomes, a pawn may land on rank 1 in Siege
   only, and a V5 state carries no tower field at all. */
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
const TH = D.SIEGE_V6.TOWER.hp;

test('lineup: King e1/e8 and towers c/g on the back ranks (6 pieces), towers carry tower:true with TOWER.hp / maxHp', () => {
  const rs = SG.create({ seed: 1 }), s = rs.s;
  const ids = s.board.filter(Boolean).map(p => p.id).sort();
  assert.deepEqual(ids, ['p1-c1', 'p1-e1', 'p1-g1', 'p2-c8', 'p2-e8', 'p2-g8']);
  ['c1', 'g1', 'c8', 'g8'].forEach(sq => {
    const p = at(s, sq);
    assert.equal(p.tower, true); assert.equal(p.hp, TH); assert.equal(p.maxHp, TH); assert.equal(p.cls, 'R');
  });
  assert.equal(at(s, 'e1').cls, 'K'); assert.equal(at(s, 'e1').hp, 2);
  assert.ok(!at(s, 'e1').tower);
  assert.equal(s.cfg.rt.siege, true); assert.equal(s.cfg.rt.v, 6);
});

test('towers never move: targets are attacks only — every off-line square within 2 and ≤ 3 squares on the rook lines, lines are blocked', () => {
  // p2 pawns at c3 (2 away), c4 (behind c3), a1 (2 away on the rank); p2 knight at c6 out of range on an open file
  let rs = withSetup({ p2: [{ sq: 'c3', cls: 'P' }, { sq: 'c4', cls: 'P' }, { sq: 'a1', cls: 'P' }] }), s = rs.s;
  let tg = E.rt.targets(s, I(s, 'c1'));
  assert.ok(tg.length > 0);
  tg.forEach(m => assert.equal(m.type, 'attack', 'a tower never gets a move'));
  assert.deepEqual(tg.map(m => m.to).sort(), ['a1', 'c3'], 'c4 is blocked by c3');
  // range 3: an open file, an enemy at c5 (4 away) is out of reach, at c4 (3 away) in reach
  rs = withSetup({ p2: [{ sq: 'c5', cls: 'P' }] }); s = rs.s;
  assert.deepEqual(E.rt.targets(s, I(s, 'c1')), []);
  rs = withSetup({ p2: [{ sq: 'c4', cls: 'P' }] }); s = rs.s;
  assert.deepEqual(E.rt.targets(s, I(s, 'c1')).map(m => m.to), ['c4']);
  // wall defence (TOWER.ring 2): every off-line square within 2 — diagonal neighbours (b2, d2), 2 away on a diagonal (a3, e3),
  // knight squares (d3) — with no line of sight; never 3 away (f2, e4)
  rs = withSetup({ p2: [{ sq: 'b2', cls: 'N' }, { sq: 'd2', cls: 'P' }, { sq: 'a3', cls: 'P' }, { sq: 'e3', cls: 'B' }, { sq: 'd3', cls: 'N' }, { sq: 'f2', cls: 'P' }, { sq: 'e4', cls: 'N' }] }); s = rs.s;
  assert.deepEqual(E.rt.targets(s, I(s, 'c1')).map(m => m.to).sort(), ['a3', 'b2', 'd2', 'd3', 'e3']);
  assert.ok(E.rt.targets(s, I(s, 'c1')).every(m => m.type === 'attack'));
  // the Siege attack map (deploy rule, brains) agrees: c1 covers b2 / d2 / d3 / e3 and the c-file, not e4
  const M = SG.attacked(rs, 'p1');
  assert.equal(M[I(s, 'b2')], 1); assert.equal(M[I(s, 'd2')], 1); assert.equal(M[I(s, 'c2')], 1); assert.equal(M[I(s, 'd3')], 1); assert.equal(M[I(s, 'e3')], 1); assert.equal(M[I(s, 'e4')], 0);
  // a V5 rook (no tower) never gets the diagonal step
  rs = withSetup({ p2: [{ sq: 'b2', cls: 'N' }] }); s = rs.s;
  const r1 = at(s, 'c1'); r1.tower = false;
  assert.ok(!E.rt.targets(s, I(s, 'c1')).some(m => m.to === 'b2'), 'a plain rook has no diagonal reach');
  // every tower of a fresh lineup: no target, never a move
  s = SG.create({ seed: 2 }).s;
  ['c1', 'g1', 'c8', 'g8'].forEach(sq => assert.deepEqual(E.rt.targets(s, I(s, sq)), []));
});

test('a tower shot carries the sgTower line (TOWER.atk), is ranged, and the tower stays on its square after a K.O.; a backfire is a miss', () => {
  let kos = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rs = withSetup({ p2: [{ sq: 'c3', cls: 'P' }] }, seed);
    const r = attack(rs.s, 'c1', 'c3', 'p1'), c = combat(r), s2 = r.state;
    assert.ok(c.lines.att.some(l => l.kind === 'sgTower' && l.value === D.SIEGE_V6.TOWER.atk), 'sgTower line');
    assert.equal(c.ranged, true);
    assert.ok(at(s2, 'c1') && at(s2, 'c1').tower, 'the tower stays');
    assert.equal(at(s2, 'c1').hp, TH, 'a tower shot never hurts the tower');
    assert.notEqual(c.kind, 'backfire');
    assert.equal(c.dmgAtt, 0);
    if (c.killedDef) { kos++; assert.equal(at(s2, 'c3'), null, 'the victim is gone, nothing moved in'); }
  }
  assert.ok(kos > 10, 'some shots K.O.');
});

test('a tower defender loses exactly 1 HP per landed blow (any band), never more', () => {
  let hits = 0, misses = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const rs = withSetup({ p2: [{ sq: 'b2', cls: 'P' }] }, seed);       // a p2 pawn strikes c1 diagonally (forward for p2 = down)
    const r = attack(rs.s, 'b2', 'c1', 'p2'), c = combat(r), t = at(r.state, 'c1');
    assert.ok(t && t.tower, 'the tower still stands after one blow');
    assert.ok(t.hp === TH || t.hp === TH - 1, 'hp ' + t.hp);
    if (t.hp === TH - 1) { hits++; assert.equal(c.dmgDef, 1); } else misses++;
    assert.equal(at(r.state, 'b2') ? at(r.state, 'b2').id : null, c.killedAtt ? null : 'p2-b2', 'the attacker never moves into a tower');
  }
  assert.ok(hits > 0 && misses > 0);
  // a tower at 1 HP falls to a landed blow
  let fell = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const rs = withSetup({ p2: [{ sq: 'b2', cls: 'P' }] }, seed);
    at(rs.s, 'c1').hp = 1;
    const r = attack(rs.s, 'b2', 'c1', 'p2'), c = combat(r);
    if (c.dmgDef > 0) { fell++; assert.equal(c.killedDef, true); assert.equal(at(r.state, 'c1') && at(r.state, 'c1').id, c.movedIn ? 'p2-b2' : undefined); }
  }
  assert.ok(fell > 0);
});

test('keep: the King defends KING.keepDef (sgKeep) while its side has a tower, and loses it with none', () => {
  let rs = withSetup({ p2: [{ sq: 'd2', cls: 'P' }] }, 4);
  let od = E.odds(rs.s, 'd2', 'e1', {});
  assert.ok(od.def.lines.some(l => l.kind === 'sgKeep' && l.value === D.SIEGE_V6.KING.keepDef), 'keep line with towers up');
  let c = combat(attack(rs.s, 'd2', 'e1', 'p2'));
  assert.ok(c.lines.def.some(l => l.kind === 'sgKeep'));
  rs = withSetup({ p2: [{ sq: 'd2', cls: 'P' }] }, 4, ['c1', 'g1']);
  od = E.odds(rs.s, 'd2', 'e1', {});
  assert.ok(!od.def.lines.some(l => l.kind === 'sgKeep'), 'no keep without a tower');
  c = combat(attack(rs.s, 'd2', 'e1', 'p2'));
  assert.ok(!c.lines.def.some(l => l.kind === 'sgKeep'));
  // one tower is enough
  rs = withSetup({ p2: [{ sq: 'd2', cls: 'P' }] }, 4, ['c1']);
  assert.ok(E.odds(rs.s, 'd2', 'e1', {}).def.lines.some(l => l.kind === 'sgKeep'));
});

test('exact odds agree with the rolled outcomes (tower shot, a blow on a tower)', () => {
  const N = 400;
  [['c1', 'c3', 'p1', { p2: [{ sq: 'c3', cls: 'P' }] }], ['b2', 'c1', 'p2', { p2: [{ sq: 'b2', cls: 'P' }] }]].forEach(([from, to, side, extra]) => {
    const od = E.odds(withSetup(extra, 1).s, from, to, {});
    let ko = 0, land = 0;
    for (let seed = 1; seed <= N; seed++) {
      const c = combat(attack(withSetup(extra, seed * 7 + 1).s, from, to, side));
      if (c.killedDef) ko++;
      if (c.dmgDef > 0) land++;
    }
    const pLand = od.ko + od.wound;
    if (side === 'p1') assert.ok(Math.abs(ko / N - od.ko) < 0.08, from + to + ' ko ' + ko / N + ' vs ' + od.ko);
    assert.ok(Math.abs(land / N - pLand) < 0.08, from + to + ' land ' + land / N + ' vs ' + pLand);
    if (side === 'p1') assert.equal(od.backfire, 0, 'a backfire on a tower shot reads as a miss');
  });
});

test('a pawn may land on its own rank 1 in Siege, never in V5 (rtDropWhy → pawnRank)', () => {
  const s6 = SG.create({ seed: 5 }).s;
  assert.equal(E.rt.dropWhy(s6, 'p1', 'P', 'b1'), null);
  assert.equal(E.rt.dropWhy(s6, 'p2', 'P', 'b8'), null);
  const rs5 = RT.create({ seed: 5 });
  const s5 = rs5.s;
  // free a rank-1 square in the V5 state and check the pawn rule still holds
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

test('reserveOf during the countdown shows the full reserve (not "back at 0"); deploys are still refused with count', () => {
  const rs = SG.create({ seed: 5, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] });
  assert.equal(rs.phase, 'count');
  const r = SG.reserveOf(rs, 'p1');
  assert.deepEqual(r.map(x => x.cls + x.n + ':' + x.cost + ':' + x.back.length), ['P8:1:0', 'N2:3:0', 'B2:3:0', 'Q1:6:0']);
  const st = SG.step(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'd3', seq: 1 }]);
  assert.ok(st.events.some(e => e.t === 'rtReject' && e.why === 'count'));
});

test('a tower never ranks up: no rank / Legend HP / promotion / hero, no rank attack line — even on its 4th kill (verifier repro)', () => {
  let kos = 0;
  for (let seed = 1; seed <= 80 && kos < 6; seed++) {
    const rs = withSetup({ p2: [{ sq: 'c3', cls: 'P', hp: 1 }] }, seed);
    const t0 = at(rs.s, 'c1'); t0.m3.wins = 3;                      // three kills already: a piece's 4th is rank 4 (Legend)
    const r = attack(rs.s, 'c1', 'c3', 'p1'), c = combat(r), t = at(r.state, 'c1');
    assert.ok(!c.lines.att.some(l => l.kind === 'rank'), 'no rank line on a tower shot');
    if (!c.killedDef) continue;
    kos++;
    assert.equal(t.cls, 'R'); assert.equal(t.tower, true); assert.equal(t.maxHp, TH); assert.equal(t.hp, TH);
    assert.equal(t.m3.rank, 0); assert.ok(!t.m3.promoted && !t.m3.promoDue && t.m3.hist == null && !t.fame);
    assert.equal(r.state.m3.promo, null);
    assert.ok(!r.events.some(e => /^(m3rank|m3legend|m3hist|m3bounty|m3promoOffer|m3promo|promote)$/.test(e.t)), r.events.map(e => e.t).join(','));
  }
  assert.ok(kos >= 3, 'some K.O. shots ' + kos);
  // a forced rank (an old save, a cheat) still adds no attack line
  const rs = withSetup({ p2: [{ sq: 'c3', cls: 'P' }] }, 2);
  at(rs.s, 'c1').m3.rank = 4;
  const od = E.odds(rs.s, 'c1', 'c3', {});
  assert.ok(!od.atk.lines.some(l => l.kind === 'rank'), 'no rank line');
});

test('full runs with veteran towers (3 wins each at the start): a tower stays a rook-tower all match (verifier promo3 / promo4 repro)', () => {
  for (let k = 0; k < 12; k++) {
    const cfg = { seed: 1000 + k * 7919, ai: { p1: null, p2: 'veteran' }, human: ['p1'] };
    let set = false;
    SG.run(cfg, { p1: 'realistic' }, null, { noEvents: true, onStep: function (rs, evs) {
      if (!set) { rs.s.board.forEach(p => { if (p && p.tower) p.m3.wins = 3; }); set = true; }
      rs.s.board.forEach(p => { if (p && p.tower) { assert.equal(p.cls, 'R', p.id); assert.equal(p.maxHp, TH, p.id); assert.equal(p.m3.rank, 0, p.id); } });
      evs.forEach(e => {
        if (e.t === 'rtPromo') assert.ok(!/-(c|g)[18]$/.test(e.id), 'tower promoted ' + e.id);
        if (e.t === 'beatStart' && e.kind === 'shot') {
          const a = I(rs.s, e.from), b = I(rs.s, e.to), dc = Math.abs(a % 8 - b % 8), dr = Math.abs((a >> 3) - (b >> 3));
          assert.ok((dc === 0 || dr === 0) ? Math.max(dc, dr) <= 3 : Math.max(dc, dr) <= 2, 'shot ' + e.from + '→' + e.to);
        }
      });
    } });
  }
});
