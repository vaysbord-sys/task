'use strict';
/* «Осада» / Siege V7 — the brains (js/ai-siege.js): the deploy brain only returns legal deploys, reads public info only (a proxy
   throws on the other side's rs.ai, rs.log, rs.pol), answers a King threat (deploy a defender that strikes the attacker; take
   the attacker; block the line), never deploys onto a square where the unit hangs; and the chess logic of every automatic move
   (SEE with P1 N3 B3 R5 Q9): a queen attacked by a pawn takes it when safe, else retreats to a safe square; a queen never takes
   a pawn defended by a pawn; an attacked undefended knight moves to safety or captures; a free capture is taken; no automatic
   move is a losing capture; a human order (Manual or Auto) is never altered; AI-vs-AI play has no engine errors. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
require('../js/rt.js');
const SG = require('../js/siege.js').siege;
const A = require('../js/ai-siege.js').aisiege;
const D = BC.data, U = BC.util, X = D.SIEGE_V6;
const LEVELS = ['rookie', 'veteran', 'warlord'];
const ROOKS = ['a1', 'h1', 'a8', 'h8'];

let SEQ = 0;
function tick(rs, inputs) { return SG.step(rs, (inputs || []).map(x => Object.assign({ tick: rs.tick + 1, seq: ++SEQ }, x))).events; }
function withSetup(extra, cfg, drop) {
  const orig = D.siegeLineup;
  D.siegeLineup = () => { const o = orig(); ['p1', 'p2'].forEach(sd => { o[sd] = o[sd].filter(x => !(drop || []).includes(x.sq)).concat(extra[sd] || []); }); return o; };
  try { return SG.create(Object.assign({ seed: 5, ai: { p1: null, p2: null }, human: ['p1', 'p2'], pilot: { p1: false, p2: false } }, cfg || {})); } finally { D.siegeLineup = orig; }
}
const I = (s, sq) => U.sqToIdx(sq, s.size);
const sqOf = (s, id) => { for (let i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return U.idxToSq(i, s.size); return null; };
const idAt = (s, sq) => s.board[I(s, sq)].id;
/** a position past the truce (turn 11, p1 to move), the brain's pick for `side` at `level` */
function brain(extra, level, seed, side, drop) {
  const rs = withSetup(extra, { seed: seed || 5 }, drop === undefined ? ROOKS : drop);
  while (rs.phase === 'count') tick(rs);
  rs.beat.n = rs.turn.n = 10;
  const n = 11, sd = side || 'p1';
  return { rs, b: A.beat(rs, sd, level, { eligible: SG._.eligible(rs, sd, n), n }) };
}

test('the deploy brain only returns legal deploys, at every level (30 seeds, sampled through whole matches)', () => {
  let picks = 0, inTurn = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const lvl = LEVELS[seed % 3], opp = LEVELS[(seed + 1) % 3];
    SG.run({ seed, ai: { p1: lvl, p2: opp }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
      if (rs.tick % 13 || rs.over) return;
      ['p1', 'p2'].forEach(side => {
        const p = A.deploy(rs, side, rs.ai[side].level);
        if (!p) return;
        picks++;
        assert.equal(SG._.squareWhy(rs, side, p.cls, p.sq), null, side + ' ' + p.cls + '@' + p.sq + ' t ' + rs.t);
        assert.ok(SG.costOf(rs, side, p.cls) <= SG.elixir(rs, side));
        const T = SG.turn(rs);
        if (T.side === side && T.phase === 'turn' && !T.deployed) { inTurn++; assert.equal(SG.deployWhy(rs, side, p.cls, p.sq), null); }
      });
    } });
  }
  assert.ok(picks > 300 && inTurn > 20, 'picks ' + picks + ' in turn ' + inTurn);
});

test('no peek: the brains read public info only (a proxy throws on the other side\'s rs.ai, rs.log, rs.pol)', () => {
  const guard = (rs, side) => {
    const opp = side === 'p1' ? 'p2' : 'p1';
    const aiP = new Proxy(rs.ai, { get(t, k) { if (k === opp) throw new Error('peeked at rs.ai.' + opp); return t[k]; } });
    return new Proxy(rs, { get(t, k) {
      if (k === 'log' || k === 'pol') throw new Error('peeked at rs.' + String(k));
      if (k === 'ai') return aiP;
      return t[k];
    } });
  };
  let calls = 0;
  for (const lvl of LEVELS) {
    SG.run({ seed: 40 + lvl.length, ai: { p1: 'veteran', p2: lvl }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
      if (rs.tick % 17 || rs.over) return;
      const g = guard(rs, 'p2');
      const a = A.deploy(rs, 'p2', lvl), b = A.deploy(g, 'p2', lvl);
      assert.deepEqual(b, a);
      const n = rs.beat.n + 1, el = SG._.eligible(rs, 'p2', n);
      const x = A.beat(rs, 'p2', lvl, { eligible: el, n }), y = A.beat(g, 'p2', lvl, { eligible: el, n });
      assert.deepEqual(y, x);
      A.deployList(g, 'p2', lvl); A.threats(g.s, 'p2');
      assert.equal(A.bestShot(g, 'p2'), null, 'no tower shots');
      calls++;
    } });
  }
  assert.ok(calls > 100);
  const rs = SG.run({ seed: 52, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }, {}, 30000, { noEvents: true }).rs;
  const before = JSON.stringify(A.deployList(rs, 'p2', 'veteran'));
  rs.elix.p1 = 0; rs.ai.p1.pending = { cls: 'Q', sq: 'd1', readyAt: rs.t + 1 }; rs.log.push({ tick: 1, kind: 'deploy' });
  assert.equal(JSON.stringify(A.deployList(rs, 'p2', 'veteran')), before);
});

test('SEE: P1 N3 B3 R5 Q9; a defended pawn costs the queen; a free piece is its value; the King never trades', () => {
  assert.deepEqual(['P', 'N', 'B', 'R', 'Q'].map(c => X.CHESS.value[c]), [1, 3, 3, 5, 9]);
  assert.ok(X.CHESS.value.K > 9);
  let rs = withSetup({ p1: [{ sq: 'd1', cls: 'Q' }], p2: [{ sq: 'd5', cls: 'P' }, { sq: 'e6', cls: 'P' }] }, {}, ROOKS);
  const N = rs.s.size;
  assert.equal(A.see(rs.s.board, N, I(rs.s, 'd5'), 'p1'), 1 - 9, 'QxP, PxQ');
  rs = withSetup({ p1: [{ sq: 'd1', cls: 'R' }], p2: [{ sq: 'd6', cls: 'N' }] }, {}, ROOKS);
  assert.equal(A.see(rs.s.board, N, I(rs.s, 'd6'), 'p1'), 3, 'a free knight');
  rs = withSetup({ p1: [{ sq: 'd4', cls: 'N' }], p2: [{ sq: 'e6', cls: 'N' }, { sq: 'f7', cls: 'P' }] }, {}, ROOKS);
  assert.ok(A.see(rs.s.board, N, I(rs.s, 'e6'), 'p1') === 0, 'an even trade');
});

test('a queen attacked by a pawn takes it when that is safe, at every level that notices', () => {
  ['veteran', 'warlord'].forEach(l => {
    for (let seed = 1; seed <= 6; seed++) {
      const { rs, b } = brain({ p1: [{ sq: 'd4', cls: 'Q' }], p2: [{ sq: 'e5', cls: 'P' }] }, l, seed);
      assert.ok(b, l);
      assert.deepEqual([b.id, b.act.type, b.act.to], [idAt(rs.s, 'd4'), 'attack', 'e5'], l + '/' + seed);
      assert.ok(b.chess.see >= 0 && b.chess.capture);
    }
  });
  // a Rookie that does not notice still takes the free pawn (a winning capture beats any quiet move)
  const { b } = brain({ p1: [{ sq: 'd4', cls: 'Q' }], p2: [{ sq: 'e5', cls: 'P' }] }, 'rookie', 1);
  assert.equal(b.act.to, 'e5');
});

test('a queen attacked by a defended pawn retreats to a safe square (never takes the pawn)', () => {
  LEVELS.forEach(l => {
    for (let seed = 1; seed <= 6; seed++) {
      const { rs, b } = brain({ p1: [{ sq: 'd4', cls: 'Q' }], p2: [{ sq: 'e5', cls: 'P' }, { sq: 'f6', cls: 'P' }] }, l, seed);
      assert.ok(b, l);
      assert.notEqual(b.act.to, 'e5', l + ' took a defended pawn with the queen');
      if (l !== 'rookie') {
        assert.equal(b.id, idAt(rs.s, 'd4'), l + ': the queen moves');
        assert.equal(b.chess.tag, 'save');
      }
      if (b.id === idAt(rs.s, 'd4')) assert.equal(SG.attacked(rs, 'p2')[I(rs.s, b.act.to)], 0, l + ' fled to an attacked square ' + b.act.to);
    }
  });
});

test('a queen never takes a pawn defended by a pawn (all levels, many seeds)', () => {
  LEVELS.forEach(l => {
    for (let seed = 1; seed <= 12; seed++) {
      const { b } = brain({ p1: [{ sq: 'd1', cls: 'Q' }], p2: [{ sq: 'd5', cls: 'P' }, { sq: 'e6', cls: 'P' }] }, l, seed);
      assert.ok(!b || b.act.to !== 'd5', l + '/' + seed + ' QxP defended');
    }
  });
});

test('an attacked undefended knight moves to a safe square or captures (SEE ≥ 0)', () => {
  ['veteran', 'warlord'].forEach(l => {
    for (let seed = 1; seed <= 6; seed++) {
      const { rs, b } = brain({ p1: [{ sq: 'c3', cls: 'N' }], p2: [{ sq: 'c8', cls: 'R' }] }, l, seed);
      assert.equal(b.id, idAt(rs.s, 'c3'), l + ': the knight acts');
      if (b.act.type === 'attack') assert.ok(b.chess.see >= 0);
      else assert.equal(SG.attacked(rs, 'p2')[I(rs.s, b.act.to)], 0, l + ' ' + b.act.to + ' is attacked');
      assert.equal(b.chess.tag, 'save');
    }
  });
  // with a free pawn in reach it may capture instead — never into an attacked square
  const { rs, b } = brain({ p1: [{ sq: 'c3', cls: 'N' }], p2: [{ sq: 'c8', cls: 'R' }, { sq: 'b5', cls: 'P' }] }, 'warlord', 2);
  assert.equal(b.id, idAt(rs.s, 'c3'));
  assert.ok(b.act.to === 'b5' || SG.attacked(rs, 'p2')[I(rs.s, b.act.to)] === 0);
});

test('a free capture is taken (every level): a rook takes an undefended knight', () => {
  LEVELS.forEach(l => {
    for (let seed = 1; seed <= 6; seed++) {
      const { b } = brain({ p1: [{ sq: 'd1', cls: 'R' }], p2: [{ sq: 'd6', cls: 'N' }] }, l, seed);
      assert.deepEqual([b.act.type, b.act.to, b.chess.tag], ['attack', 'd6', 'free'], l + '/' + seed);
    }
  });
});

test('King attacked: take the attacker; else block the line; the deploy brain sends a defender that strikes the attacker', () => {
  // a p2 knight on d3 strikes e1: the c2 pawn takes it
  ['veteran', 'warlord'].forEach(l => {
    const { b } = brain({ p1: [{ sq: 'c2', cls: 'P' }], p2: [{ sq: 'd3', cls: 'N' }] }, l, 3);
    assert.deepEqual([b.act.type, b.act.to, b.chess.tag], ['attack', 'd3', 'king'], l);
  });
  // a p2 rook on e5 strikes e1 down the file, nobody can take it: block on e2..e4 (King at 1 HP: even an unsafe square)
  ['veteran', 'warlord'].forEach(l => {
    const r = brain({ p1: [{ sq: 'c2', cls: 'N' }], p2: [{ sq: 'e5', cls: 'R' }] }, l, 3);
    r.rs.s.board[I(r.rs.s, 'e1')].hp = 1;
    const b = A.beat(r.rs, 'p1', l, { eligible: SG._.eligible(r.rs, 'p1', 11), n: 11 });
    assert.deepEqual([b.act.to, b.chess.tag], ['e3', 'king'], l);
  });
  // the deploy brain: an urgent defender that strikes the knight
  const rs = withSetup({ p2: [{ sq: 'd3', cls: 'N' }] }, { seed: 4 }, ROOKS);
  while (rs.phase === 'count') tick(rs);
  rs.elix.p1 = 10 * X.ELIXIR.regenMs;
  const p = A.deploy(rs, 'p1', 'veteran');
  assert.ok(p, 'a defender');
  assert.equal(SG._.squareWhy(rs, 'p1', p.cls, p.sq), null);
  assert.ok(A.strikesFrom(rs.s, p.cls, 'p1', I(rs.s, p.sq), I(rs.s, 'd3')), p.cls + '@' + p.sq + ' strikes d3');
});

test('the deploy brain never hangs a unit for free: no pick lands where the enemy can take it at a profit (whole matches)', () => {
  let picks = 0, bad = 0;
  for (let seed = 1; seed <= 18; seed++) {
    const lvl = LEVELS[seed % 3];
    SG.run({ seed: seed * 7, ai: { p1: 'warlord', p2: lvl }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
      if (rs.tick % 11 || rs.over) return;
      ['p1', 'p2'].forEach(side => {
        if (rs.ai[side].level === 'rookie') return;
        const p = A.deploy(rs, side, rs.ai[side].level);
        if (!p) return;
        picks++;
        if (SG.attacked(rs, side === 'p1' ? 'p2' : 'p1')[I(rs.s, p.sq)]) bad++;
      });
    } });
  }
  assert.ok(picks > 100, 'picks ' + picks);
  assert.equal(bad, 0, 'deploys onto attacked squares');
});

test('no automatic move is a losing capture (except a King defence); chess stats over AI-vs-AI and Auto-pilot runs', () => {
  const tot = { badMade: 0, caps: 0, saved: 0, hang: 0 };
  for (let seed = 1; seed <= 9; seed++) {
    const lvl = LEVELS[seed % 3];
    const r = SG.run({ seed: seed * 17, ai: { p1: null, p2: lvl }, human: ['p1'] }, {}, null, { noEvents: false });
    r.events.filter(e => e.t === 'beatStart' && e.by === 'brain').forEach(e => assert.ok(e.chess, 'a brain beat carries its chess tag'));
    ['p1', 'p2'].forEach(sd => {
      const c = r.rs.stats[sd].chess;
      tot.badMade += c.badMade; tot.caps += c.winCaps + c.freeCaps + c.evenCaps; tot.saved += c.saved; tot.hang += c.hang;
    });
  }
  assert.equal(tot.badMade, 0, 'losing captures');
  assert.ok(tot.caps > 20 && tot.saved > 10, JSON.stringify(tot));
});

test('a human order is never altered: a Manual (or Auto) order for a losing capture runs exactly as given', () => {
  [false, true].forEach(pilotOn => {
    let ran = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const rs = withSetup({ p1: [{ sq: 'd1', cls: 'Q' }], p2: [{ sq: 'd5', cls: 'P' }, { sq: 'e6', cls: 'P' }] }, { seed, pilot: { p1: pilotOn, p2: false } }, ROOKS);
      while (rs.phase === 'count') tick(rs);
      rs.beat.n = rs.turn.n = 2 * (X.TURN.truce || 0) + 1;          // past the truce, p1's turn
      const q = idAt(rs.s, 'd1');
      const ev = [];
      for (let k = 0; k < 80 && !ev.some(e => e.t === 'beatStart'); k++) ev.push(...tick(rs, k === 0 ? [{ side: 'p1', kind: 'order', id: q, to: 'd5' }] : []));
      const bs = ev.find(e => e.t === 'beatStart');
      assert.deepEqual([bs.actor, bs.by, bs.kind, bs.to], [q, 'order', 'fight', 'd5'], 'pilot ' + pilotOn);
      assert.equal(bs.chess, null, 'orders carry no brain tag');
      while (rs.t < bs.actAt + 100 && !rs.over) ev.push(...tick(rs));
      assert.ok(ev.some(e => e.t === 'rtFight' && e.attId === q && e.at === bs.actAt), 'the queen struck d5 as ordered');
      assert.equal(rs.stats.p1.chess.badMade, 0, 'an order is not counted as a brain move');
      ran++;
    }
    assert.equal(ran, 4);
  });
});

test('AI vs AI: 0 engine errors over 3 levels × 10 seeds; every match ends; ≤ 1 live fight', () => {
  for (const lvl of LEVELS) {
    for (let seed = 1; seed <= 10; seed++) {
      let live = 0;
      const r = SG.run({ seed: seed * 31, ai: { p1: lvl, p2: LEVELS[seed % 3] }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
        let n = 0; rs.fights.forEach(f => { if (f.until > rs.t) n++; }); if (n > live) live = n;
      } });
      assert.equal(r.rs.errors, 0, lvl + ' seed ' + seed + ' ' + r.rs.lastError);
      assert.ok(r.rs.over);
      assert.ok(live <= 1);
    }
  }
});
