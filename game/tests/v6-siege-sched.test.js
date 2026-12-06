'use strict';
/* V6 «Осада» / Siege — the scheduler (js/siege.js): validate reasons (§2.4), elixir math (start 5, cap 10, regen, rush ×2,
   catch-up ×1.25, tower +3, waste, fullMs), the reserve (cheapest unit, return after 10 s at +1, max +2), tower fire cadence,
   static King / tower orders, Manual pieces act only on orders, every win path (regicide, towers, the time tiebreaks, an
   overtime hit, a draw, surrender), the event contract vs tests/fixtures/siege-events.json, determinism / replay, and the
   V5 guard (the rt-events fixture run keeps its hash). */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
const ART = require('../js/ai-rt.js').airt;
const SG = require('../js/siege.js').siege;
const A = require('../js/ai-siege.js').aisiege;
const D = BC.data, U = BC.util, X = D.SIEGE_V6;

function mk(o) { return SG.create(Object.assign({ seed: 9, ai: { p1: null, p2: null }, human: ['p1', 'p2'] }, o || {})); }
let SEQ = 0;
function tick(rs, inputs) { return SG.step(rs, (inputs || []).map(x => Object.assign({ tick: rs.tick + 1, seq: ++SEQ }, x))).events; }
function toPlay(rs) { const ev = []; while (rs.phase === 'count') ev.push(...tick(rs)); return ev; }
function until(rs, ms, inputsAt) { const ev = []; while (!rs.over && rs.t < ms) ev.push(...tick(rs, inputsAt ? inputsAt(rs) : [])); return ev; }
function withSetup(extra, cfg, drop) {
  const orig = D.siegeLineup;
  D.siegeLineup = () => {
    const o = orig();
    ['p1', 'p2'].forEach(sd => { o[sd] = o[sd].filter(x => !(drop || []).includes(x.sq)).concat((extra && extra[sd]) || []); });
    return o;
  };
  try { return mk(cfg); } finally { D.siegeLineup = orig; }
}
const I = (s, sq) => U.sqToIdx(sq, s.size);
const findSq = (s, id) => { for (let i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return U.idxToSq(i, s.size); return null; };

test('validate: every deploy / order reason of §2.4 is reachable, in order; a rejected deploy emits rtReject with cls and sq', () => {
  const rs = mk({ reserve: { Q: 0 } });
  assert.equal(SG.validate(rs, { side: 'p3', kind: 'deploy', cls: 'P', sq: 'b2' }), 'side');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }), 'count');
  const ev0 = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }]);
  assert.ok(ev0.some(e => e.t === 'rtReject' && e.why === 'count' && e.cls === 'P' && e.sq === 'b2'));
  toPlay(rs);
  const W = (cls, sq) => SG.validate(rs, { side: 'p1', kind: 'deploy', cls, sq });
  assert.equal(W('R', 'b2'), 'cls'); assert.equal(W('K', 'b2'), 'cls');
  assert.equal(W('Q', 'd2'), 'none', 'no queen in this reserve');
  const rs2 = mk(); toPlay(rs2);
  assert.equal(SG.validate(rs2, { side: 'p1', kind: 'deploy', cls: 'Q', sq: 'd2' }), 'elixir', 'Q costs 6, start 5');
  assert.equal(W('P', 'z9'), 'square');
  assert.equal(W('P', 'b4'), 'rank');
  assert.equal(SG.validate(rs, { side: 'p2', kind: 'deploy', cls: 'P', sq: 'b5' }), 'rank', 'p2 ranks are 6–8');
  assert.equal(W('P', 'e1'), 'occupied');
  rs.resv.b2 = rs.t + 1000;
  assert.equal(W('P', 'b2'), 'reserved');
  delete rs.resv.b2;
  assert.equal(W('P', 'b2'), null);
  const ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'z9' }]);
  const rj = ev.find(e => e.t === 'rtReject');
  assert.deepEqual([rj.kind, rj.why, rj.cls, rj.sq, rj.card, rj.id], ['deploy', 'square', 'P', 'z9', null, null]);
  // attacked: a p2 knight on c4 strikes b2 / d2 / a3 / e3
  const ra = withSetup({ p2: [{ sq: 'c4', cls: 'N' }] }); toPlay(ra);
  ['b2', 'd2', 'a3', 'e3'].forEach(sq => assert.equal(SG.validate(ra, { side: 'p1', kind: 'deploy', cls: 'P', sq }), 'attacked', sq));
  assert.equal(SG.validate(ra, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'a2' }), null);
  assert.ok(!SG.legalDeploySquares(ra, 'p1', 'P').includes('b2'));
  // pawns may stand on rank 1 in Siege
  assert.equal(W('P', 'b1'), null);
  // orders
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'nope', to: 'b3' }), 'piece');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'p2-e8', to: 'e7' }), 'piece', 'not your piece');
  ['order', 'cancel', 'hold'].forEach(k => {
    assert.equal(SG.validate(rs, { side: 'p1', kind: k, id: 'p1-e1', to: 'e2' }), 'static', k + ' King');
    assert.equal(SG.validate(rs, { side: 'p1', kind: k, id: 'p1-c1', to: 'c2' }), 'static', k + ' tower');
  });
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'card', card: 'x' }), 'kind');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'warp' }), 'kind');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'emote', key: 'wp' }), null);
  SG.surrender(rs, 'p1');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }), 'over');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'p1-c1', to: 'c2' }), 'over');
});

test('elixir: start 5, +1 per regenMs, cap 10 with waste and fullMs, rush ×2, catch-up ×1.25, a deploy pays its cost', () => {
  const R = X.ELIXIR.regenMs;
  let rs = mk(); toPlay(rs);
  assert.equal(SG.elixir(rs, 'p1'), 5);
  until(rs, R);
  assert.equal(SG.elixir(rs, 'p1'), 6);
  until(rs, R * 5 + 100);
  assert.equal(SG.elixir(rs, 'p1'), 10);
  const w0 = rs.wasted.p1, f0 = rs.fullMs.p1;
  until(rs, R * 6);
  assert.equal(SG.elixir(rs, 'p1'), 10);
  assert.ok(rs.wasted.p1 > w0 && rs.fullMs.p1 > f0, 'waste and time at max counted');
  assert.equal(SG.elixirFrac(rs, 'p1'), 1);
  const ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'N', sq: 'b1' }]);
  const dp = ev.find(e => e.t === 'sgDeploy'), el = ev.find(e => e.t === 'sgElixir');
  assert.equal(dp.cost, 3); assert.equal(el.delta, -3); assert.equal(el.value, 7); assert.equal(el.reason, 'deploy');
  assert.deepEqual(ev.filter(e => /^(sgDeploy|sgElixir|rtDrop|rtStatus)$/.test(e.t)).map(e => e.t), ['sgDeploy', 'sgElixir', 'rtDrop', 'rtStatus']);
  // rush ×2 (clockMs 60 s → rush at 15 s) and the rate event
  rs = mk({ clockMs: 60000 }); toPlay(rs);
  const e1 = rs.elix.p1; tick(rs); assert.equal(rs.elix.p1 - e1, 100);
  const evR = until(rs, 15000);
  assert.equal(rs.phase, 'rush');
  assert.ok(evR.some(e => e.t === 'sgPhase' && e.phase === 'rush' && e.at === 15000));
  const rr = evR.find(e => e.t === 'sgRate' && e.side === 'p1');
  assert.ok(rr && rr.fast && rr.perMin === +(60000 / R * 2).toFixed(1));
  const e2 = rs.elix.p2; tick(rs); assert.equal(rs.elix.p2 - e2, 200);
  // catch-up: 5+ eaten value behind → ×1.25
  rs = mk(); toPlay(rs);
  rs.eaten.p2.value = X.CATCHUP.gap;
  const evC = tick(rs);
  assert.equal(rs.catchUp.p1, true); assert.equal(rs.catchUp.p2, false);
  assert.ok(evC.some(e => e.t === 'sgRate' && e.side === 'p1' && e.catchUp));
  const e3 = rs.elix.p1; tick(rs); assert.equal(rs.elix.p1 - e3, 125);
  assert.deepEqual(SG.rate(rs, 'p1'), { perMin: +(60000 / R * 1.25).toFixed(1), fast: false, catchUp: true });
});

test('a felled tower gives its side +3 elixir (sgTowerDown, sgElixir towerFall) and stops shooting', () => {
  let seen = 0;
  for (let seed = 8; seed <= 30 && seen < 2; seed++) {
    const r = SG.run({ seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: 'realistic' });
    const downs = r.events.filter(e => e.t === 'sgTowerDown');
    downs.forEach(d => {
      seen++;
      assert.equal(d.elixir, X.TOWER.fallElixir);
      const el = r.events.find(e => e.t === 'sgElixir' && e.reason === 'towerFall' && e.at === d.at && e.side === d.side);
      assert.ok(el && el.delta >= 0 && el.delta <= X.TOWER.fallElixir && el.value <= X.ELIXIR.max);
      assert.ok(!r.events.some(e => e.t === 'sgShot' && e.towerId === d.id && e.at > d.at), 'a felled tower never shoots');
    });
  }
  assert.ok(seen >= 1, 'some run fells a tower');
});

test('reserve: the cheapest ready unit lands, a fallen unit returns after RETURN.ms at +1 (max +2)', () => {
  const rs = mk(); toPlay(rs);
  let ro = SG.reserveOf(rs, 'p1');
  assert.deepEqual(ro.map(x => [x.cls, x.n, x.cost]), [['P', 8, 1], ['N', 2, 3], ['B', 2, 3], ['Q', 1, 6]]);
  let uid = null;
  for (let round = 0; round < 3; round++) {
    // give elixir, deploy the pawn, then take it off the board (a death) and wait for its return
    rs.elix.p1 = 10 * X.ELIXIR.regenMs;
    const ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'a1' }]);
    const dp = ev.find(e => e.t === 'sgDeploy');
    assert.ok(dp, 'deployed in round ' + round);
    if (round === 0) { uid = dp.uid; assert.equal(uid, 'p1-u1'); assert.equal(dp.cost, 1); }
    assert.equal(SG.reserveOf(rs, 'p1')[0].n, round ? 0 : 7);
    rs.s.board[I(rs.s, 'a1')] = null;
    const evF = tick(rs);
    const fall = evF.find(e => e.t === 'sgFall');
    assert.ok(fall && fall.side === 'p1' && fall.cls === 'P');
    assert.equal(fall.returnAt, rs.t + X.RETURN.ms);
    ro = SG.reserveOf(rs, 'p1');
    assert.equal(ro[0].n, round ? 0 : 7, 'the fallen unit is away');
    assert.equal(ro[0].back.length, round ? 8 : 1, 'away units (round ≥ 1: the other pawns are parked)');
    assert.equal(ro[0].cost, round ? null : 1, 'the other pawns are still cheapest; none ready → cost null');
    const evB = until(rs, fall.returnAt);
    const back = evB.find(e => e.t === 'sgReturn');
    assert.ok(back, 'returned');
    assert.equal(back.at, fall.returnAt);
    assert.equal(back.uid, fall.uid);
    assert.equal(back.cost, 1 + Math.min(round + 1, X.RETURN.maxUp) * X.RETURN.up);
    // force the returned unit to be the one picked next by making it the only pawn
    rs.reserve.p1.forEach(u => { if (u.cls === 'P' && u.uid !== fall.uid) u.backAt = 1e12; });
  }
  assert.equal(rs.reserve.p1.find(u => u.uid === uid).up, X.RETURN.maxUp, '+1 per fall, capped at +2');
  assert.equal(SG.costOf(rs, 'p1', 'P'), 1 + X.RETURN.maxUp);
});

test('tower fire: ≥ everyMs between a tower\'s shots, every shot inside a shot beat of its side, never without a target', () => {
  let shots = 0;
  for (const [a, b] of [['rookie', 'veteran'], ['warlord', 'veteran'], ['veteran', 'rookie']]) {
    for (let seed = 1; seed <= 3; seed++) {
      const r = SG.run({ seed, ai: { p1: a, p2: b }, human: [] });
      const last = {};
      r.events.forEach(e => {
        if (e.t !== 'sgShot') return;
        shots++;
        if (last[e.towerId] != null) assert.ok(e.at - last[e.towerId] >= X.TOWER.everyMs, e.towerId + ' reload');
        last[e.towerId] = e.at;
        const bs = r.events.filter(x => x.t === 'beatStart' && x.kind === 'shot' && x.actor === e.towerId && x.actAt === e.at);
        assert.equal(bs.length, 1, 'inside its beat');
        assert.equal(bs[0].side, e.side);
        assert.ok(e.targetId);
      });
    }
  }
  assert.ok(shots > 5);
});

test('Manual (pilot off): the side waits waitMs for an order, its pieces act only by order, an order starts the next beat', () => {
  const rs = mk({ pilot: { p1: false }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }); toPlay(rs);
  assert.equal(SG.pilot(rs, 'p1'), false);
  tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'd2' }]);
  const ev = until(rs, 20000);
  const p1Beats = ev.filter(e => e.t === 'beatStart' && e.side === 'p1');
  p1Beats.forEach(e => assert.ok(e.by === 'order' || e.by === 'tower', 'Manual never lets the brain act: ' + e.by));
  const w = ev.find(e => e.t === 'waitOrder' && e.side === 'p1');
  assert.ok(w, 'a Manual slot waits');
  assert.equal(w.ms, X.BEAT.waitMs);
  const pn = ev.find(e => e.t === 'pass' && e.side === 'p1' && e.why === 'noOrder' && e.n === w.n);
  assert.ok(pn && pn.at === w.at + X.BEAT.waitMs, 'pass noOrder after exactly waitMs');
  // an order during a wait → beatStart by:'order' on the next tick
  let w2 = null;
  for (let k = 0; k < 400 && !w2; k++) { const e = tick(rs).find(x => x.t === 'waitOrder' && x.side === 'p1'); if (e) w2 = e; }
  assert.ok(w2);
  const id = SG._.eligible(rs, 'p1', rs.beat.n)[0];
  const sq = findSq(rs.s, id);
  const to = sq[0] + (+sq[1] + 1);
  const evO = tick(rs, [{ side: 'p1', kind: 'order', id, to }]);
  const bs = evO.find(e => e.t === 'beatStart');
  assert.ok(bs, 'the order starts a beat in the same tick it is accepted');
  assert.deepEqual([bs.side, bs.by, bs.actor, bs.n], ['p1', 'order', id, w2.n]);
});

test('win paths: regicide, both towers, timeTowers / timeKing / timeEaten, an overtime hit, a draw at clock + otMs, surrender', () => {
  // both towers
  let rs = mk(); toPlay(rs);
  rs.s.board[I(rs.s, 'c8')] = null; rs.s.board[I(rs.s, 'g8')] = null;
  let ev = tick(rs);
  assert.deepEqual([rs.over.winner, rs.over.reason], ['p1', 'towers']);
  const end = ev.find(e => e.t === 'sgEnd');
  assert.ok(end && end.winner === 'p1' && end.towers.p2 === 0);
  assert.equal(SG.result(rs).reason, 'towers');
  // the time tiebreaks
  const tb = (prep) => { const r = mk({ clockMs: 3000 }); toPlay(r); prep(r); until(r, 3100); return r.over; };
  let o = tb(r => { r.s.board[I(r.s, 'g8')] = null; });
  assert.deepEqual([o.winner, o.reason, o.late], ['p1', 'timeTowers', true]);
  o = tb(r => { r.s.board.find(p => p && p.id === 'p1-e1').hp = 1; });
  assert.deepEqual([o.winner, o.reason], ['p2', 'timeKing']);
  o = tb(r => { r.eaten.p2.n = 1; });
  assert.deepEqual([o.winner, o.reason], ['p2', 'timeEaten']);
  // equal at the clock → overtime; the first tower hit / King blow wins; nothing → a draw at clock + otMs
  rs = mk({ clockMs: 3000 }); toPlay(rs);
  ev = until(rs, 3000);
  assert.equal(rs.phase, 'ot');
  assert.ok(ev.some(e => e.t === 'sgPhase' && e.phase === 'ot' && e.at === 3000));
  rs.otWinner = 'p2'; tick(rs);
  assert.deepEqual([rs.over.winner, rs.over.reason], ['p2', 'ot']);
  rs = mk({ clockMs: 3000 }); toPlay(rs);
  until(rs, 3000 + X.CLOCK.otMs + 200);
  assert.deepEqual([rs.over.winner, rs.over.draw, rs.over.reason, rs.over.t], [null, true, 'draw', 3000 + X.CLOCK.otMs]);
  // surrender
  rs = mk(); toPlay(rs);
  ev = SG.surrender(rs, 'p1');
  assert.deepEqual([rs.over.winner, rs.over.reason], ['p2', 'surrender']);
  assert.ok(ev.some(e => e.t === 'sgEnd' && e.reason === 'surrender'));
  assert.deepEqual(SG.surrender(rs, 'p2'), [], 'only once');
  // regicide and the other reasons occur in real AI-vs-AI play; a match always ends
  const reasons = {};
  for (let seed = 1; seed <= 12; seed++) {
    const r = SG.run({ seed, ai: { p1: 'warlord', p2: seed % 2 ? 'rookie' : 'veteran' }, human: [] }, {}, null, { noEvents: true });
    assert.ok(r.rs.over); assert.equal(r.rs.errors, 0);
    reasons[r.rs.over.reason] = (reasons[r.rs.over.reason] || 0) + 1;
    assert.ok(r.rs.t <= X.CLOCK.ms + X.CLOCK.otMs);
  }
  assert.ok(reasons.regicide || reasons.towers, JSON.stringify(reasons));
});

test('regicide: a King at 1 HP out of grace falls to a landed blow and ends the match', () => {
  let done = 0;
  for (let seed = 1; seed <= 30 && done < 3; seed++) {
    const rs = withSetup({ p1: [{ sq: 'd7', cls: 'Q' }] }, { seed, pilot: { p1: false } }); toPlay(rs);
    rs.s.board.find(p => p && p.id === 'p2-e8').hp = 1;
    const qid = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'Q').id;
    rs.bars[qid] = { readyAt: 0, dur: 2000, hold: 0, stag: 0, pre: null };
    let ev = tick(rs, [{ side: 'p1', kind: 'order', id: qid, to: 'e8' }]);
    ev = ev.concat(until(rs, 8000));
    const f = ev.find(e => e.t === 'rtFight' && e.attId === qid && e.defId === 'p2-e8');
    if (!f || !(f.dmgDef > 0)) continue;
    done++;
    assert.deepEqual([rs.over.winner, rs.over.reason], ['p1', 'regicide']);
    assert.ok(ev.some(e => e.t === 'sgEnd' && e.reason === 'regicide'));
  }
  assert.ok(done >= 1);
});

test('event contract: a fresh seed-7 run emits every sample type of tests/fixtures/siege-events.json with the same fields and the same hash', () => {
  const fx = require('./fixtures/siege-events.json');
  const pol = (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 20000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 30000) out.push({ kind: 'pilot', on: true });
    return out;
  };
  const r = SG.run({ seed: 7, armies: fx.armies, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: pol });
  assert.equal(SG.hash(r.rs), fx.hash, 'the engine changed: regenerate tests/fixtures/siege-events.json');
  const counts = {};
  r.events.forEach(e => { counts[e.t] = (counts[e.t] || 0) + 1; });
  assert.deepEqual(counts, fx.counts);
  const first = {};
  r.events.forEach(e => { if (!first[e.t]) first[e.t] = e; });
  Object.keys(fx.samples).forEach(k => {
    const t = fx.samples[k].t;
    assert.ok(first[t], 'event type ' + t);
    Object.keys(fx.samples[k]).forEach(f => assert.ok(f in first[t], t + '.' + f));
  });
  ['sgPhase', 'sgDeploy', 'sgElixir', 'rtDrop', 'beatStart', 'beatEnd', 'pass', 'waitOrder', 'rtFight', 'rtMove', 'sgFall', 'sgReturn', 'sgEnd']
    .forEach(t => assert.ok(fx.samples[t], 'fixture has ' + t));
  ['sgTowerDown', 'sgPhase_rush', 'sgPhase_ot', 'beatEnd_cut', 'rtReject'].forEach(k => assert.ok(fx.samples[k] || fx.more.samples[k], 'fixture covers ' + k));
  assert.ok(!r.events.some(e => e.t === 'rtThreat'), 'Siege emits no rtThreat');
  assert.equal(r.rs.over.reason, fx.over.reason);
});

test('determinism: same seed + inputs → same hash; replay(cfg, log) with orders and pilot flips → the same hash', () => {
  const pol = (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 15000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 26000) out.push({ kind: 'pilot', on: true });
    return out;
  };
  for (const seed of [3, 11, 29]) {
    const cfg = { seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] };
    const a = SG.run(cfg, { p1: pol }, null, { noEvents: true }), b = SG.run(cfg, { p1: pol }, null, { noEvents: true });
    assert.equal(SG.hash(a.rs), SG.hash(b.rs));
    assert.ok(a.rs.log.some(x => x.kind === 'pilot') && a.rs.log.some(x => x.kind === 'order') && a.rs.log.some(x => x.kind === 'deploy'));
    assert.equal(SG.hash(SG.replay(cfg, a.rs.log)), SG.hash(a.rs), 'replay seed ' + seed);
  }
  const h1 = SG.hash(SG.run({ seed: 1, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }, {}, null, { noEvents: true }).rs);
  const h2 = SG.hash(SG.run({ seed: 2, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }, {}, null, { noEvents: true }).rs);
  assert.notEqual(h1, h2);
});

test('V5 guard: the rt-events fixture run keeps its stored hash (50879140) and V5 states know nothing of Siege', () => {
  const fx = require('./fixtures/rt-events.json');
  assert.equal(fx.hash, '50879140');
  const pol = (rs, side) => {
    const out = ART.policies.good(rs, side);
    if (rs.t === 20000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 30000) out.push({ kind: 'pilot', on: true });
    return out;
  };
  const r = RT.run({ seed: 7, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: pol });
  assert.equal(RT.hash(r.rs), fx.hash);
  assert.ok(!('mode' in r.rs) || r.rs.mode !== 'siege');
});
