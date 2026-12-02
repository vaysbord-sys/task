/* V4 AI (docs/V4-combat.md §8): the expectimax search on the two-dice tier. K4 (the search's compact board) must mirror
 * the engine move for move; plans are deterministic per state + seed; matches stay legal; the wall-clock cap and the node
 * budget hold; Easy fights; legacy tiers and missions keep the V3 search. Tactics: tests/ai-tactics.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, A = BC.ai, D = BC.data, RNG = BC.rng, K4 = A._v4.K4;
const PLAIN = { cards: false, strikes: false, fate: false, skills: false, specials: true };

function v4match(seed, o) {
  o = o || {};
  return E.newMatch({ tier: 'v4', board: 'sekigahara8', mode: 'ai', seed, armies: seed % 2 ? { p1: 'maurya', p2: 'tokugawa' } : { p1: 'tokugawa', p2: 'maurya' },
    ai: { p1: 'veteran', p2: 'veteran' }, human: [], clock: { ms: o.ms || D.MATCH_MS } });
}
/** positions from seeded random-ish play (mostly attacks, so they get deep and bloody) */
function positions(n, seed0) {
  const out = [];
  for (let g = 0; out.length < n; g++) {
    let s = v4match(seed0 + g);
    const rnd = RNG.mulberry32(seed0 * 31 + g);
    for (let ply = 0; ply < 50 && !s.over; ply++) {
      if (ply % 7 === 5) out.push(s);
      const acts = E.legalActions(s, PLAIN), atk = acts.filter(a => a.type === 'attack');
      s = E.apply(s, atk.length && rnd() < 0.5 ? atk[Math.floor(rnd() * atk.length)] : acts[Math.floor(rnd() * acts.length)]).state;
    }
  }
  return out.slice(0, n);
}
function same(s, q) {
  const NN = s.size * s.size, a = q.a;
  for (let i = 0; i < NN; i++) {
    const p = s.board[i], pc = p ? (p.side === 'p1' ? 1 : -1) * K4.CODE[p.cls] : 0;
    if (pc !== a[i]) return 'piece on ' + i;
    if (p && (p.hp !== a[NN + i] || p.maxHp !== a[2 * NN + i] || Math.min(p.stars, D.STAR_CAP) !== a[3 * NN + i] ||
      !!p.armour !== !!(a[4 * NN + i] & 1) || !!p.moved !== !!(a[4 * NN + i] & 2))) return 'piece state on ' + i;
  }
  if ((s.over ? (s.over.winner === 'p1' ? 1 : -1) : 0) !== q.over) return 'over';
  if (!s.over && (s.turn === 'p1' ? 1 : -1) !== q.t) return 'turn';
  if (s.players.p1.elixir !== q.e1 || s.players.p2.elixir !== q.e2) return 'elixir';
  if (s.players.p1.wp !== q.w1 || s.players.p2.wp !== q.w2) return 'score';
  return null;
}

test('ai v4: K4 mirrors the engine — every legal action and every result row, over random v4 games', () => {
  let checks = 0;
  const buf = new Int32Array(512);
  for (let g = 0; g < 6; g++) {
    let s = v4match(700 + g);
    const rnd = RNG.mulberry32(g * 7 + 1);
    for (let ply = 0; ply < 70 && !s.over; ply++) {
      assert.ok(K4.simple(s), 'a Quick v4 position is simple');
      const pos = K4.fromState(s), n = K4.gen(pos, buf, false), legal = E.legalActions(s, PLAIN);
      assert.equal(n, legal.length, 'same number of actions (g' + g + ' ply ' + ply + ')');
      for (let k = 0; k < n; k++) {
        const m = buf[k], ty = K4.mType(m), a = { type: ['move', 'attack', 'move', 'pass'][ty] };
        if (ty !== K4.T_PASS) { a.from = E._.S(s, K4.mFrom(m)); a.to = E._.S(s, K4.mTo(m)); }
        if (K4.mPr(m)) a.promo = 'Q';
        if (ty === K4.T_ATK) { a.special = !!K4.mSp(m); a.power = rnd() < 0.5; }
        const rows = ty === K4.T_ATK ? K4.rowsOf(pos, m, a.power) : [null];
        for (const r of rows) {
          const eng = E.apply(s, r ? Object.assign({}, a, { faces: r.rep.slice() }) : a, { sim: true }).state;
          const err = same(eng, K4.make(pos, m, r));
          assert.equal(err, null, 'g' + g + ' ply ' + ply + ' ' + JSON.stringify(a) + (r ? ' rep ' + r.rep : '') + ': ' + err);
          checks++;
        }
      }
      const atk = legal.filter(x => x.type === 'attack');
      s = E.apply(s, atk.length && rnd() < 0.6 ? atk[Math.floor(rnd() * atk.length)] : legal[Math.floor(rnd() * legal.length)]).state;
    }
  }
  assert.ok(checks > 5000, 'checked ' + checks);
});

test('ai v4: the same state and seed give the same plan (every level; with or without a deterministic clock)', () => {
  const tick = (function () { let t = 0; return function () { return (t += 0.001); }; })();
  positions(12, 900).forEach(function (s, k) {
    ['rookie', 'veteran', 'warlord'].forEach(function (lv) {
      const a = A.plan(s, lv, null, { timeLeftMs: 120000 }), b = A.plan(s, lv, null, { timeLeftMs: 120000 });
      assert.ok(a.v4, 'V4 search');
      assert.deepEqual(a.action, b.action, lv + ' position ' + k);
      const c = A.plan(s, lv, tick, { timeLeftMs: 120000, deterministic: true });
      assert.deepEqual(c.action, a.action, lv + ' position ' + k + ' (deterministic:true ignores the clock)');
    });
  });
});

test('ai v4: AI-vs-AI matches stay legal to the end; attacks carry special/power booleans and never dice', () => {
  const pairs = [['rookie', 'warlord'], ['veteran', 'rookie'], ['warlord', 'veteran']];
  pairs.forEach(function (pr, g) {
    let s = v4match(5100 + g, { ms: 90000 }), clock = 90000, guard = 0, attacks = 0;
    while (!s.over && guard++ < 400) {
      if (clock <= 0) { s = E.apply(s, { type: 'timeUp' }).state; break; }
      const lv = s.turn === 'p1' ? pr[0] : pr[1], a = A.choose(s, lv, null, { timeLeftMs: clock });
      assert.ok(!('faces' in a) && !('face' in a) && !('face2' in a), 'no forced dice');
      if (a.type === 'attack') {
        attacks++;
        assert.equal(typeof a.special, 'boolean'); assert.equal(typeof a.power, 'boolean');
        if (a.special) assert.ok(s.players[s.turn].elixir >= D.ELIXIR.cost, 'special only on a full bar');
      }
      s = E.apply(s, a).state;          // throws on an illegal action
      clock -= 4000;
    }
    assert.ok(s.over, pr.join(' vs ') + ' finished');
    assert.ok(attacks > 0);
  });
});

test('ai v4: the wall-clock cap holds with a slow injected clock; the node budget holds without one', () => {
  const s = positions(1, 1300)[0];
  let t = 0;
  const slow = function () { return (t += 40); };           // every read costs 40 ms
  const r = A.plan(s, 'warlord', slow, { timeLeftMs: 200000 });
  assert.ok(r.v4 && r.timedOut, 'it ran out of time');
  // the search reads the clock every 256 nodes (≈ 1 ms on a throttled phone); here each read jumps 40 ms, so allow 3 reads
  assert.ok(r.ms <= A.L4.warlord.cap + 120, 'stopped after ' + r.ms + ' ms of injected time (cap ' + A.L4.warlord.cap + ')');
  assert.doesNotThrow(function () { E.apply(s, r.action); });
  t = 0;
  const r2 = A.plan(s, 'veteran', slow, { timeLeftMs: 200000, budgetMs: 60 });
  assert.ok(r2.ms <= 60 + 120, 'budgetMs lowers the cap (' + r2.ms + ')');
  assert.doesNotThrow(function () { E.apply(s, r2.action); });
  positions(6, 1400).forEach(function (p) {
    ['rookie', 'veteran', 'warlord'].forEach(function (lv) {
      const x = A.plan(p, lv, null, {});
      assert.ok(x.nodes <= A.L4[lv].nodes + 8, lv + ' used ' + x.nodes + ' nodes');
    });
  });
  const tiny = A.plan(s, 'warlord', null, { nodes: 30 });
  assert.doesNotThrow(function () { E.apply(s, tiny.action); }, 'a tiny budget still returns a legal action');
});

test('ai v4: Easy fights — with a capture of K.O. ≥ 40 % on the board it attacks in at least 12 of 20 positions', () => {
  const pool = [];
  for (let g = 0; pool.length < 20 && g < 400; g++) {
    let s = v4match(2000 + g);
    const rnd = RNG.mulberry32(g + 77);
    for (let ply = 0; ply < 40 && !s.over; ply++) {
      const acts = E.legalActions(s, PLAIN);
      const good = acts.some(a => a.type === 'attack' && !a.special && E.odds(s, a.from, a.to).ko >= 0.4 && s.board[E._.I(s, a.to)].cls !== 'K');
      if (good && ply >= 6) { pool.push(s); break; }
      s = E.apply(s, acts.filter(a => a.type === 'move')[Math.floor(rnd() * acts.filter(a => a.type === 'move').length)] || acts[0]).state;
    }
  }
  assert.equal(pool.length, 20);
  const n = pool.filter(s => A.choose(s, 'rookie', null, {}).type === 'attack').length;
  assert.ok(n >= 12, 'Easy attacked in ' + n + ' / 20');
});

test('ai v4: legacy tiers and missions keep the V3 search (legal plans, no v4 flag)', () => {
  const v3 = E.newMatch({ tier: 'v3', board: 'sekigahara8', seed: 3, clock: { ms: D.MATCH_MS } });
  const r3 = A.plan(v3, 'warlord', null, {});
  assert.ok(!r3.v4);
  assert.doesNotThrow(function () { E.apply(v3, r3.action); });
  const C = BC.campaign;
  assert.ok(C && C.buildCfg && C.missionsOf, 'campaign loaded');
  const id = C.missionsOf(1)[0].id, s = E.newMatch(C.buildCfg(id));
  assert.equal(s.cfg.tier, 'v4');
  assert.equal(K4.simple(s), false, 'missions are not simple');
  if (s.turn !== 'p1') return;
  const r = A.plan(s, 'veteran', null, { nodes: 500 });
  assert.ok(!r.v4);
  assert.doesNotThrow(function () { E.apply(s, r.action); });
});

test('ai v4: plan() keeps its public shape (action, value, ms, nodes, level, depth) and the special rule', () => {
  const s = positions(1, 1700)[0];
  const r = A.plan(s, 'veteran', null, {});
  ['action', 'value', 'ms', 'nodes', 'level', 'depth'].forEach(function (k) { assert.ok(k in r, k); });
  assert.equal(r.level, 'veteran');
  assert.ok(Array.isArray(r.ranked) && r.ranked.length > 0);
  assert.equal(A.plan(s, 'warlord', null, {}).depth >= 3 || A.plan(s, 'warlord', null, {}).timedOut, true, 'Hard reaches 3 plies');
});
