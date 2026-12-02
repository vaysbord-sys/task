/* elixir.test.js — V3 §2.2–2.4, §2.10 (combat.md §1.6 list 1–9): the elixir bar, specials and their perks, PERFECT,
 * honest dice (the face never depends on special / power), legacy tiers untouched, per-troop counters. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, A = BC.ai;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function v3(p1, p2, extra) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v3', seed: 12, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
function withElixir(s, side, n) { const t = E.clone(s); t.players[side].elixir = n; return t; }
function kingStep(s) {   // a harmless move for the side to move
  const a = E.legalActions(s).find(x => x.type === 'move' && at(s, x.from).cls === 'K') || E.legalActions(s).find(x => x.type === 'move');
  return E.apply(s, a);
}

test('E1/1: v3 start — p1 3 (2 + its first turn), p2 0; after p1 acts p2 reads 1', () => {
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 1, clock: { ms: D.MATCH_MS } });
  assert.equal(s.players.p1.elixir, 3); assert.equal(s.players.p2.elixir, 0);
  assert.equal(s.players.p1.hand.length, 0, 'no cards in v3'); assert.equal(s.players.p1.spirit, 0);
  const r = E.apply(s, { type: 'move', from: 'e2', to: 'e4' });
  assert.equal(r.state.players.p2.elixir, 1);
  assert.ok(r.events.some(e => e.t === 'elixir' && e.side === 'p2' && e.reason === 'turn' && e.delta === 1 && e.value === 1));
  // cfg.elixirStart overrides (lessons)
  assert.equal(E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 1, elixirStart: { p1: 4, p2: 2 } }).players.p1.elixir, 5);
});

test('E1/2: +1 at the start of each own turn, capped at 5 (no event at the cap)', () => {
  let s = v3([{ sq: 'e1', cls: 'K' }], [{ sq: 'e8', cls: 'K' }]);
  const seen = [];
  for (let k = 0; k < 12; k++) { const r = kingStep(s); s = r.state; seen.push(s.players.p1.elixir); }
  assert.ok(Math.max.apply(null, seen) === 5 && seen[seen.length - 1] === 5);
  const r = kingStep(withElixir(s, 'p2', 5));
  assert.equal(r.state.players.p2.elixir, 5);
  assert.ok(!r.events.some(e => e.t === 'elixir' && e.side === 'p2'), 'a full bar does not overflow');
});

test('E2/3: a special at 4 throws; at 5 it pays all 5 and emits reason special', () => {
  const s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }], [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P' }]);
  assert.throws(() => E.apply(withElixir(s, 'p1', 4), { type: 'attack', from: 'd4', to: 'e5', special: true }), /not enough elixir/);
  const r = E.apply(withElixir(s, 'p1', 5), { type: 'attack', from: 'd4', to: 'e5', special: true });
  assert.equal(r.state.players.p1.elixir, 0);
  const ev = r.events.find(e => e.t === 'elixir' && e.reason === 'special');
  assert.ok(ev && ev.delta === -5 && ev.value === 0 && ev.id === 'samuraiHit');
  const c = r.events.find(e => e.t === 'combat');
  assert.equal(c.special, 'samuraiHit'); assert.equal(c.power, false);
  assert.equal(r.state.players.p1.specials, 1); assert.equal(r.state.players.p1.attacks, 1);
  assert.throws(() => E.apply(E.newMatch({ board: 'sekigahara8', tier: 'basic', seed: 1, setup: { p1: [{ sq: 'd4', cls: 'P' }], p2: [{ sq: 'e5', cls: 'P' }] } }),
    { type: 'attack', from: 'd4', to: 'e5', special: true }), /not enough elixir/, 'no elixir outside v3');
  // moving never spends elixir
  const m = E.apply(withElixir(s, 'p1', 5), { type: 'move', from: 'e1', to: 'f1' });
  assert.equal(m.state.players.p1.elixir, 5);
});

test('E1/4: +1 when your troop is K.O.\'d (the revenge drop)', () => {
  const s = withElixir(v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'Q' }], [{ sq: 'e8', cls: 'K' }, { sq: 'd5', cls: 'P' }]), 'p2', 1);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: 14 });
  assert.ok(r.events.some(e => e.t === 'elixir' && e.side === 'p2' && e.reason === 'loss' && e.delta === 1));
  assert.equal(r.state.players.p2.elixir, 3, '1 + loss + its turn');
});

test('E2/E3/5: odds({special}) — mod +3 (clamped), hit = 5·(14+m)%, Knight CRIT 17–20, safe clash, dmg +1 on HIT', () => {
  const s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }, { sq: 'c3', cls: 'N' }, { sq: 'f1', cls: 'Q' }],
               [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P' }, { sq: 'b5', cls: 'B' }, { sq: 'f7', cls: 'P' }]);
  const o0 = E.odds(s, 'd4', 'e5'), o1 = E.odds(s, 'd4', 'e5', { special: true });
  assert.equal(o1.mod, o0.mod + 3);
  assert.equal(Math.round(o1.hit * 100), Math.min(95, 5 * (14 + o1.mod)));
  assert.ok(o1.breakdown.some(b => b.kind === 'special' && b.value === 3 && b.id === 'samuraiHit' && b.label === 'Samurai Hit'));
  assert.equal(o1.special, 'samuraiHit');
  assert.equal(o0.dmgDef, 1); assert.equal(o1.dmgDef, 2, 'dmg perk: +1 ❤ on HIT');
  const n0 = E.odds(s, 'c3', 'b5'), n1 = E.odds(s, 'c3', 'b5', { special: true });
  assert.equal(n0.p.cut, 1 / 20); assert.equal(n1.p.cut, 4 / 20, 'Minamoto Strike: CRIT on 17–20'); assert.equal(n1.critFrom, 17);
  const q = E.odds(s, 'f1', 'f7', { special: true });
  assert.equal(q.mod, 5, 'Queen +2 +3 = 5 (clamp)'); assert.equal(q.hit, 0.95);
  // the King's safe clash: in a CLASH only the defender is hurt
  const k = v3([{ sq: 'e4', cls: 'K' }], [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'R' }]);
  assert.equal(E.odds(k, 'e4', 'e5').dmgAtt, 1); assert.equal(E.odds(k, 'e4', 'e5', { special: true }).dmgAtt, 0);
  const kf = E.odds(k, 'e4', 'e5', { special: true }).faces.clash[0];
  const kr = E.apply(withElixir(k, 'p1', 5), { type: 'attack', from: 'e4', to: 'e5', special: true, face: kf });
  const c = kr.events.find(e => e.t === 'combat');
  assert.equal(c.band, 'clash'); assert.equal(c.dmgAtt, 0); assert.equal(c.dmgDef, 1);
  assert.equal(at(kr.state, 'e4').blocks, 1, 'the safe clash counts as a block for the King');
  // E4 formula over every MOD from −5 to +5
  for (let m = -5; m <= 5; m++) {
    const t = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P', stars: Math.max(0, m) }], [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P', guard: Math.max(0, -m) }]);
    const tt = E.clone(t); tt.board[ix(tt, 'e5')].guard = Math.max(0, -m); tt.board[ix(tt, 'd4')].stars = Math.max(0, Math.min(3, m));
    const o = E.odds(tt, 'd4', 'e5');
    assert.equal(Math.round(o.hit * 100), Math.min(95, Math.max(45, 5 * (14 + o.mod))), 'mod ' + o.mod);
  }
});

test('E4/6: power adds +1 labelled Perfect and respects the clamp', () => {
  const s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }, { sq: 'f1', cls: 'Q' }], [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P' }, { sq: 'f7', cls: 'P' }]);
  const o = E.odds(s, 'd4', 'e5', { power: true });
  assert.ok(o.breakdown.some(b => b.label === 'Perfect' && b.value === 1 && b.kind === 'power'));
  assert.equal(o.mod, E.odds(s, 'd4', 'e5').mod + 1);
  assert.equal(Math.round((E.odds(s, 'd4', 'e5', { power: true }).hit - E.odds(s, 'd4', 'e5').hit) * 100), 5, '+5 percentage points');
  assert.equal(E.odds(s, 'f1', 'f7', { special: true, power: true }).mod, 5, 'clamped at +5');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', power: true });
  assert.equal(r.events.find(e => e.t === 'combat').power, true);
});

test('E6/7: the same seed and actions give the same faces with or without special / power', () => {
  for (let g = 0; g < 20; g++) {
    const s = withElixir(E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 300 + g, setup: {
      p1: [{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'R' }], p2: [{ sq: 'e8', cls: 'K' }, { sq: 'd6', cls: 'R' }] } }), 'p1', 5);
    const f = x => E.apply(s, Object.assign({ type: 'attack', from: 'd4', to: 'd6' }, x)).events.find(e => e.t === 'combat').face;
    const a = f({}), b = f({ special: true }), c = f({ power: true }), d = f({ special: true, power: true });
    assert.ok(a === b && b === c && c === d, 'faces ' + [a, b, c, d]);
    assert.equal(a, BC.rng.d20(300 + g, s.ply, s.dieK));
  }
});

test('E8/8: legacy tiers emit no elixir events and keep no elixir; legalActions adds special variants only on request', () => {
  for (const tier of [1, 2, 3, 'basic', 'quick']) {
    let s = E.newMatch({ board: 'sekigahara8', tier, seed: 4 });
    for (let k = 0; k < 6 && !s.over; k++) {
      const r = E.apply(s, E.legalActions(s, { cards: false })[0]);
      assert.ok(!r.events.some(e => e.t === 'elixir'), 'tier ' + tier);
      s = r.state;
    }
    assert.equal(s.players.p1.elixir, 0);
  }
  const s = withElixir(v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }], [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P' }]), 'p1', 5);
  assert.ok(!E.legalActions(s).some(a => a.special), 'off by default (AI search width unchanged)');
  assert.ok(E.legalActions(s, { specials: true }).some(a => a.special && a.from === 'd4' && a.to === 'e5'));
  assert.ok(!E.legalActions(withElixir(s, 'p1', 4), { specials: true }).some(a => a.special));
  assert.equal(E.canSpecial(s, 'p1'), true); assert.equal(E.canSpecial(withElixir(s, 'p1', 4), 'p1'), false);
});

test('E5/9: BC.ai.special is deterministic per seed and ply; AI attacks carry special/power booleans', () => {
  const s = withElixir(v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'N' }], [{ sq: 'e8', cls: 'K' }, { sq: 'e6', cls: 'R' }]), 'p1', 5);
  const a = { type: 'attack', from: 'd4', to: 'e6' };
  for (const lv of ['rookie', 'veteran', 'warlord']) assert.equal(A.special(s, a, lv), A.special(s, a, lv));
  assert.equal(A.special(s, a, 'veteran'), true, 'a Rook target is worth the bar');
  assert.equal(A.special(withElixir(s, 'p1', 3), a, 'veteran'), false, 'needs a full bar');
  for (const lv of ['rookie', 'veteran', 'warlord']) {
    const p1 = A.plan(s, lv, null, { timeLeftMs: 200000 }), p2 = A.plan(s, lv, null, { timeLeftMs: 200000 });
    assert.deepEqual(p1.action, p2.action);
    if (p1.action.type === 'attack') {
      assert.equal(typeof p1.action.special, 'boolean'); assert.equal(typeof p1.action.power, 'boolean');
      assert.equal(p1.action.face, undefined);
      E.apply(s, p1.action);   // legal
    }
  }
  // the PERFECT rate is seeded and ordered rookie < veteran < warlord over many plies
  const free = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'Q' }], [{ sq: 'h8', cls: 'K' }, { sq: 'd5', cls: 'P' }]);   // a free capture
  const rate = lv => { let n = 0, k = 0; for (let g = 0; g < 200; g++) { const t = E.clone(free); t.cfg = Object.assign({}, t.cfg, { seed: 900 + g }); const x = A.plan(t, lv, null, {}).action; if (x.type === 'attack') { k++; if (x.power) n++; } } return n / Math.max(1, k); };
  const rr = rate('rookie'), rv = rate('veteran');
  assert.ok(rr > 0.15 && rr < rv && rv < 0.75, 'rookie ' + rr + ' < veteran ' + rv);
  // legacy tier: no special / power fields
  const L = E.newMatch({ board: 'sekigahara8', tier: 'basic', seed: 3, setup: { p1: [{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'N' }], p2: [{ sq: 'e8', cls: 'K' }, { sq: 'e6', cls: 'R' }] } });
  const la = A.choose(L, 'veteran', null, {});
  assert.equal(la.special, undefined); assert.equal(la.power, undefined);
});

test('§2.10 counters: blocks (took 0 and survived), wounds (lost ≥ 1 ❤), kos; cloned and JSON-safe', () => {
  let s = v3([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'R' }], [{ sq: 'e8', cls: 'K' }, { sq: 'd6', cls: 'R' }]);
  const miss = E.odds(s, 'd4', 'd6').faces.repelled[0], hit = E.odds(s, 'd4', 'd6').faces.hit[0];
  let r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', face: miss });
  assert.equal(at(r.state, 'd6').blocks, 1); assert.equal(at(r.state, 'd6').wounds, 0);
  assert.equal(r.events.find(e => e.t === 'combat').blocked, true);
  s = E.clone(r.state); s.turn = 'p1';
  r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', face: hit });
  assert.equal(at(r.state, 'd6').wounds, 1);
  const c = E.clone(r.state);
  assert.equal(c.board[ix(c, 'd6')].blocks, 1); assert.equal(c.board[ix(c, 'd6')].wounds, 1);
  assert.equal(JSON.parse(JSON.stringify(r.state)).board[ix(c, 'd6')].wounds, 1);
  const info = E.pieceInfo(r.state, 'd6', 'en');
  assert.equal(info.blocks, 1); assert.equal(info.wounds, 1);
});
