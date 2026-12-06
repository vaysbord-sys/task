'use strict';
/* Hybrid Auto («Автобитва»): the orders that steer the AI's plan3 (js/ai.js orderBias3 / autoOrders3, D.AUTO_M3).
   Neutral orders must change nothing; a stance, a focus target and a rally square only add a small bias AFTER the search;
   the autopilot keeps the gold under the overflow line; everything is deterministic; the AI's own orders have a kill switch. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { BC, E, CM, mk, idx, phase, undaze, K1, K2 } = require('./m3-helpers.js');
const AI = BC.ai, A3 = AI._m3, D = BC.data;

function positions(n, seed) {
  const out = [];
  let s = mk(null, { seed: seed || 5, mode: 'ai', ai: { p1: 'rookie', p2: 'rookie' } });
  for (let k = 0; k < 200 && out.length < n && !s.over; k++) {
    const a = AI.choose(s, 'rookie', null, { deterministic: true });
    if (!a) break;
    s = E.apply(s, Object.assign({ t: 900 * (k + 1) }, a)).state;
    if (k % 3 === 2 && !s.over && !s.m3.promo) out.push(s);
  }
  return out;
}
const plan = (s, opts) => AI.plan(s, opts.level || 'veteran', null, Object.assign({ deterministic: true, spells: false }, opts));

test('hybrid ai 1: AUTO_M3 holds the numbers (pace table, gold line, bias weights, AI orders switch)', () => {
  const X = D.AUTO_M3;
  assert.deepEqual(X.PACE, { calm: { brawl: 2400, chess: 1600 }, normal: { brawl: 1500, chess: 1200 }, fast: { brawl: 900, chess: 800 } });
  assert.ok(X.PACE.normal.chess >= 1200, 'the opening ghost stays long enough to read');
  assert.equal(X.promoMs, 600); assert.equal(X.promoIdleMs, 4000); assert.equal(X.spellGraceMs, 45000);
  assert.ok(X.AI.focusAtk < X.BIAS.focus.atk, 'the AI\'s own focus pulls lighter than the player\'s'); assert.equal(X.BIAS.guard.opt, 0, 'Guard never bans the supers'); assert.equal(X.minResumeMs, 600); assert.equal(X.holdIdleMs, 10000); assert.equal(X.OVERFLOW, 20);
  assert.equal(X.lateSpellMs, 20000); assert.equal(X.lastChanceMs, 30000); assert.equal(X.rallyPlies, 8); assert.equal(X.window.gapMs, 20000);
  assert.equal(X.AI.orders, true); assert.equal(X.AI.toastGapMs, 10000);
  assert.equal(typeof A3.orderBias3, 'function'); assert.equal(typeof A3.autoOrders3, 'function'); assert.equal(typeof A3.orderNeutral3, 'function');
});

test('hybrid ai 2: neutral orders (steady, no focus, no rally) give the very same pick as no orders on 12 positions', () => {
  const ps = positions(12, 7);
  assert.equal(ps.length, 12);
  ps.forEach((s, i) => {
    const a = plan(s, {}), b = plan(s, { orders: { stance: 'steady', focusId: null, rally: null } }), c = plan(s, { orders: { stance: 'steady', gold: true } });
    assert.deepEqual(b.action, a.action, 'position ' + i);
    assert.deepEqual(c.action, a.action, 'position ' + i + ' (gold allowed)');
  });
  assert.equal(A3.orderNeutral3(null), true); assert.equal(A3.orderNeutral3({ stance: 'steady' }), true); assert.equal(A3.orderNeutral3({ stance: 'steady', keepSuper: true }), false);
  assert.equal(A3.orderNeutral3({ stance: 'charge' }), false); assert.equal(A3.orderNeutral3({ focusId: 'x' }), false); assert.equal(A3.orderNeutral3({ rally: 'd4' }), false);
});

test('hybrid ai 3: the bias units — focus, rally, charge, guard, steady', () => {
  const W = D.AUTO_M3.BIAS;
  let s = undaze(phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'c2', cls: 'P' }], p2: [K2, { sq: 'd7', cls: 'P' }, { sq: 'a4', cls: 'P' }] }), 'brawl'));
  const tgt = s.board[idx('d7')].id;
  const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, x + ' ≈ ' + y);
  near(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'd7' }, { stance: 'steady', focusId: tgt }), W.focus.atk);
  near(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'a4' }, { stance: 'steady', focusId: tgt }), 0);
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'd6' }, { stance: 'steady', focusId: tgt }), W.focus.step * 2);   // 3 → 1 squares away
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'd3' }, { stance: 'steady', focusId: tgt }), 0);                  // walking away: no malus, no bonus
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'g4' }, { stance: 'steady', rally: 'h4' }), W.rally.step * 3);
  near(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'a4' }, { stance: 'steady', rally: 'b3' }), W.rally.atk + W.rally.step);   // a fight near the flag (and a step closer)
  near(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'a4', super: true }, { stance: 'charge' }), W.charge.atk + W.charge.sup);
  near(A3.orderBias3(s, { type: 'move', from: 'c2', to: 'c4' }, { stance: 'charge' }), W.charge.fwd * 2);
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'd2' }, { stance: 'charge' }), W.charge.back);
  near(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'a4', super: true }, { stance: 'steady' }), 0);                 // the AI's own steady: neutral
  near(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'a4', super: true }, { stance: 'steady', keepSuper: true }), W.steady.sup);   // the autopilot's
  assert.ok(A3.orderBias3(s, { type: 'attack', from: 'd4', to: 'a4', super: true }, { stance: 'guard' }) <= W.guard.opt + 1e-9);
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'd2' }, { stance: 'guard' }), 0);                                 // not next to the King
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'b1' }, { stance: 'guard' }), W.guard.ring);
  near(A3.orderBias3(s, { type: 'move', from: 'a1', to: 'b2' }, { stance: 'guard' }), 0);
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'd5' }, { stance: 'steady' }), 0);                                // neutral = 0
  // p2 marches the other way: forward = rows decreasing
  s = undaze(phase(mk({ p1: [K1], p2: [K2, { sq: 'c7', cls: 'P' }] }), 'brawl')); s.turn = 'p2';
  near(A3.orderBias3(s, { type: 'move', from: 'c7', to: 'c5' }, { stance: 'charge' }), W.charge.fwd * 2);
});

test('hybrid ai 4: a focus order turns a free choice between two equal targets into the ordered one; charge prefers the fight', () => {
  const s = undaze(phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd7', cls: 'P' }, { sq: 'a4', cls: 'P' }] }), 'brawl'));
  ['d7', 'a4'].forEach(sq => {
    const r = plan(s, { orders: { stance: 'steady', focusId: s.board[idx(sq)].id } });
    assert.equal(r.action.type, 'attack', 'focus ' + sq + ' attacks');
    assert.equal(r.action.to, sq, 'focus ' + sq + ' attacks the ordered target');
  });
  const ch = plan(s, { orders: { stance: 'charge' } });
  assert.equal(ch.action.type, 'attack', 'charge takes the fight');
});

test('hybrid ai 5: the gold rule — under the overflow line the autopilot never drops or hires; at 20+ it may', () => {
  const s = undaze(phase(mk({ p1: [K1, { sq: 'd2', cls: 'P' }], p2: [K2, { sq: 'g7', cls: 'P' }] }), 'brawl'));
  s.players.p1.m3.gold = 15;
  const acts = E.legalActions(s, {});
  assert.ok(acts.some(a => a.type === 'drop'), 'a drop is legal with 15 gold');
  ['steady', 'charge', 'guard'].forEach(st => {
    const r = plan(s, { orders: { stance: st, gold: false } });
    assert.ok(r.action.type !== 'drop' && r.action.type !== 'hire', st + ': no drop under 20 gold, got ' + r.action.type);
    (r.ranked || []).forEach(x => assert.ok(x.a.type !== 'drop' && x.a.type !== 'hire', st + ': drops are not even ranked'));
  });
  s.players.p1.m3.gold = D.AUTO_M3.OVERFLOW;
  const r2 = plan(s, { orders: { stance: 'charge', gold: false } });
  assert.ok((r2.ranked || []).some(x => x.a.type === 'drop'), 'at the overflow line drops are back in the ranking');
});

test('hybrid ai 6: deterministic — the same state and orders give the same pick, also after a JSON round-trip', () => {
  const ps = positions(6, 13);
  ps.forEach((s, i) => {
    const o = { orders: { stance: ['charge', 'guard', 'steady'][i % 3], focusId: null, rally: i % 2 ? 'e5' : null, gold: false } };
    const a = plan(s, o), b = plan(s, o), c = plan(JSON.parse(JSON.stringify(s)), o);
    assert.deepEqual(b.action, a.action, 'twice ' + i); assert.deepEqual(c.action, a.action, 'json ' + i);
  });
});

test('hybrid ai 7: autoOrders3 — guard with a wounded King or a late lead, charge when trailing late or at full elixir; focus by level', () => {
  let s = undaze(phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd7', cls: 'P' }] }), 'brawl'));
  assert.deepEqual(A3.autoOrders3(s, 'veteran', 'p1'), { stance: 'steady', focusId: null, rally: null });
  s.board[idx('a1')].hp = 1;
  assert.equal(A3.autoOrders3(s, 'veteran', 'p1').stance, 'guard', 'a wounded King: guard');
  s.board[idx('a1')].hp = s.board[idx('a1')].maxHp || 2;
  s.players.p1.elixir = CM.ELIXIR.max;
  assert.equal(A3.autoOrders3(s, 'veteran', 'p1').stance, 'charge', 'full elixir: charge');
  // the foe King down to 1 HP with a piece of mine near it → the veteran hunts it, the rookie never picks a target
  s = undaze(phase(mk({ p1: [K1, { sq: 'g6', cls: 'N' }], p2: [K2, { sq: 'a7', cls: 'P' }] }), 'brawl'));
  s.board[idx('h8')].hp = 1;
  assert.equal(A3.autoOrders3(s, 'veteran', 'p1').focusId, s.board[idx('h8')].id);
  assert.equal(A3.autoOrders3(s, 'rookie', 'p1').focusId, null);
  // a veteran (rank ≥ BOUNTY.rank) of the foe is the next pick
  s = undaze(phase(mk({ p1: [K1, { sq: 'b2', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'B' }] }), 'brawl'));
  s.board[idx('e5')].m3.rank = CM.BOUNTY.rank;
  assert.equal(A3.autoOrders3(s, 'warlord', 'p1').focusId, s.board[idx('e5')].id);
});

test('hybrid ai 8: the AI uses its own orders only in a Hybrid Auto match (opts.foeOrders); the kill switch turns them off', () => {
  const ps = positions(5, 21);
  const X = D.AUTO_M3.AI, was = X.orders;
  try {
    X.orders = false;
    ps.forEach((s, i) => assert.deepEqual(plan(s, { foeOrders: true }).action, plan(s, {}).action, 'switch off ' + i));
    X.orders = true;
    ps.forEach((s, i) => {
      const own = A3.autoOrders3(s, 'veteran', s.turn);
      assert.deepEqual(plan(s, { foeOrders: true }).action, plan(s, { orders: own }).action, 'foeOrders = its autoOrders3 ' + i);
    });
  } finally { X.orders = was; }
});

test('hybrid ai 9: King care — a struck King: blocking or fleeing earns BIAS.king per attacker removed (Guard full, the autopilot half); steady without care is neutral', () => {
  const W = D.AUTO_M3.BIAS.king;
  const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, x + ' ≈ ' + y);
  const mkS = (hp) => { const s = undaze(phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'a7', cls: 'R' }] }), 'brawl')); if (hp) s.board[idx('a1')].hp = hp; return s; };
  let s = mkS();
  assert.equal(A3.kingHits3(s, 'p1'), 1, 'the rook on a7 strikes at a1');
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'a4' }, { stance: 'guard' }), W.guard * W.full);              // block (King at full HP)
  near(A3.orderBias3(s, { type: 'move', from: 'a1', to: 'b1' }, { stance: 'guard' }), W.guard * W.full);              // flee
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'a4' }, { stance: 'steady', kingCare: true }), W.care * W.full);
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'd5' }, { stance: 'guard' }), 0);                             // ignores the danger: nothing
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'a4' }, { stance: 'steady' }), 0);                            // the AI's neutral steady
  s = mkS(1);                                                                                                       // 1 HP: the full weight
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'a4' }, { stance: 'guard' }), W.guard);
  near(A3.orderBias3(s, { type: 'move', from: 'd4', to: 'a4' }, { stance: 'steady', kingCare: true }), W.care);
  assert.equal(A3.orderNeutral3({ stance: 'steady', kingCare: true }), false);
  // a safe King: King care changes no pick (identity on quiet positions)
  positions(4, 9).forEach((p, i) => { if (!A3.kingHits3(p, p.turn)) assert.deepEqual(plan(p, { orders: { stance: 'steady', kingCare: true } }).action, plan(p, {}).action, 'safe ' + i); });
  // the AI's own focus carries its lighter pull
  const t2 = undaze(phase(mk({ p1: [K1, { sq: 'b2', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'B' }] }), 'brawl'));
  t2.board[idx('e5')].m3.rank = CM.BOUNTY.rank;
  assert.equal(A3.autoOrders3(t2, 'warlord', 'p1').focusAtk, D.AUTO_M3.AI.focusAtk);
});

test('hybrid ai 10: autoSpell3 — the autopilot may cast only after the grace, with a King at 1 HP, or late; never without a charge', () => {
  const X = D.AUTO_M3;
  const s = undaze(phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd7', cls: 'P' }] }), 'brawl'));
  assert.equal(A3.autoSpell3(s, 'p1', 1e9, 1000), false, 'no charge: never');
  s.players.p1.m3.spell = 1;
  assert.equal(A3.autoSpell3(s, 'p1', 0, 200000), false, 'just banked: the player\'s turn to tap');
  assert.equal(A3.autoSpell3(s, 'p1', X.spellGraceMs - 1, 200000), false);
  assert.equal(A3.autoSpell3(s, 'p1', X.spellGraceMs, 200000), true, 'after the grace');
  assert.equal(A3.autoSpell3(s, 'p1', 0, X.lateSpellMs), true, 'the late safety net');
  s.board[idx('h8')].hp = 1;
  assert.equal(A3.autoSpell3(s, 'p1', 0, 200000), true, 'a King at 1 HP: now');
  s.board[idx('h8')].hp = 2; s.players.p1.m3.casts = 1;
  if (CM.SPELL.once) assert.equal(A3.autoSpell3(s, 'p1', 1e9, 1000), false, 'spent: never');
});
