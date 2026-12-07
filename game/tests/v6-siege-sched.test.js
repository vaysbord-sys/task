'use strict';
/* «Осада» / Siege V7 — the scheduler (js/siege.js): validate reasons (deploy: over, count, cls, turn, deployed, none, elixir, then
   the square rules; endTurn; orders — the King is static, rooks are not), elixir math (start 5, cap 10, regen, rush ×2, catch-up
   ×1.25, waste, fullMs), the reserve (cheapest unit, return after RETURN.ms at +1, max +2; a fallen rook returns at COST.R),
   Manual pieces act only on orders, every win path (regicide = an immediate win; on time: more King HP, then more material eaten
   — timeKing / timeEaten; overtime; a draw; surrender) and the result shape, the event contract vs
   tests/fixtures/siege-events.json, determinism / replay (orders, pilot flips, endTurn), and the V5 guard (the rt-events fixture
   run keeps its hash 50879140). */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
const ART = require('../js/ai-rt.js').airt;
const SG = require('../js/siege.js').siege;
const A = require('../js/ai-siege.js').aisiege;
const D = BC.data, U = BC.util, X = D.SIEGE_V6;

function mk(o) { return SG.create(Object.assign({ seed: 9, ai: { p1: null, p2: null }, human: ['p1', 'p2'], pilot: { p1: false, p2: false } }, o || {})); }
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
/** advance until `side` has an open turn with no deploy yet (both sides Manual: the other side ends its turns) */
function myTurn(rs, side) {
  for (let k = 0; k < 600; k++) {
    const T = SG.turn(rs);
    if (T.side === side && T.phase === 'turn' && !T.deployed) return;
    tick(rs, T.phase === 'turn' && T.manual ? [{ side: T.side, kind: 'endTurn' }] : []);
  }
  throw new Error('no turn for ' + side);
}
const I = (s, sq) => U.sqToIdx(sq, s.size);
const findSq = (s, id) => { for (let i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return U.idxToSq(i, s.size); return null; };

test('validate: every deploy / endTurn / order reason is reachable, in order; a rejected deploy emits rtReject with cls and sq', () => {
  const rs = mk({ reserve: { Q: 0 } });
  assert.equal(SG.validate(rs, { side: 'p3', kind: 'deploy', cls: 'P', sq: 'b2' }), 'side');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }), 'count');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'endTurn' }), 'count');
  const ev0 = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }]);
  assert.ok(ev0.some(e => e.t === 'rtReject' && e.why === 'count' && e.cls === 'P' && e.sq === 'b2'));
  toPlay(rs);
  assert.deepEqual([SG.turn(rs).side, SG.turn(rs).phase], ['p1', 'turn']);
  const W = (cls, sq, side) => SG.validate(rs, { side: side || 'p1', kind: 'deploy', cls, sq });
  assert.equal(W('K', 'b2'), 'cls'); assert.equal(W('X', 'b2'), 'cls');
  assert.equal(W('P', 'b7', 'p2'), 'turn', 'not p2\'s turn');
  assert.equal(W('Q', 'd2'), 'none', 'no queen in this reserve');
  assert.equal(W('R', 'd2'), 'none', 'both rooks are on the board');
  const rs2 = mk(); toPlay(rs2);
  assert.equal(SG.validate(rs2, { side: 'p1', kind: 'deploy', cls: 'Q', sq: 'd2' }), 'elixir', 'Q costs 6, start 5');
  assert.equal(W('P', 'z9'), 'square');
  assert.equal(W('P', 'b4'), 'rank');
  assert.equal(W('P', 'e1'), 'occupied');
  rs.resv.b2 = rs.t + 1000;
  assert.equal(W('P', 'b2'), 'reserved');
  delete rs.resv.b2;
  assert.equal(W('P', 'b2'), null);
  assert.equal(W('P', 'b1'), null, 'pawns may stand on rank 1 in Siege');
  const ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'z9' }]);
  const rj = ev.find(e => e.t === 'rtReject');
  assert.deepEqual([rj.kind, rj.why, rj.cls, rj.sq, rj.card, rj.id], ['deploy', 'square', 'P', 'z9', null, null]);
  tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }]);
  assert.equal(W('P', 'c2'), 'deployed', 'one deploy per turn');
  // attacked: a p2 knight on c4 strikes b2 / d2 / a3 / e3
  const ra = withSetup({ p2: [{ sq: 'c4', cls: 'N' }] }); toPlay(ra);
  ['b2', 'd2', 'a3', 'e3'].forEach(sq => assert.equal(SG.validate(ra, { side: 'p1', kind: 'deploy', cls: 'P', sq }), 'attacked', sq));
  assert.equal(SG.validate(ra, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'c2' }), null);
  assert.ok(!SG.legalDeploySquares(ra, 'p1', 'P').includes('b2'));
  // endTurn
  assert.equal(SG.validate(rs, { side: 'p2', kind: 'endTurn' }), 'turn');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'endTurn' }), null);
  // orders: the King is static, a rook is an ordinary piece
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'nope', to: 'b3' }), 'piece');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'p2-e8', to: 'e7' }), 'piece', 'not your piece');
  ['order', 'cancel', 'hold'].forEach(k => assert.equal(SG.validate(rs, { side: 'p1', kind: k, id: 'p1-e1', to: 'e2' }), 'static', k + ' King'));
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'p1-a1', to: 'a3' }), null, 'a rook takes orders');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'card', card: 'x' }), 'kind');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'warp' }), 'kind');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'emote', key: 'wp' }), null);
  SG.surrender(rs, 'p1');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }), 'over');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'endTurn' }), 'over');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'order', id: 'p1-a1', to: 'a2' }), 'over');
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
  myTurn(rs, 'p1');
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

test('reserve: the cheapest ready unit lands, a fallen unit returns after RETURN.ms at +1 (max +2)', () => {
  const rs = mk(); toPlay(rs);
  let ro = SG.reserveOf(rs, 'p1');
  assert.deepEqual(ro.map(x => [x.cls, x.n, x.cost]), [['P', 8, 1], ['N', 2, 3], ['B', 2, 3], ['R', 0, null], ['Q', 1, 6]]);
  let uid = null;
  for (let round = 0; round < 3; round++) {
    myTurn(rs, 'p1');
    rs.elix.p1 = 10 * X.ELIXIR.regenMs;
    const ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'b1' }]);
    const dp = ev.find(e => e.t === 'sgDeploy');
    assert.ok(dp, 'deployed in round ' + round);
    if (round === 0) { uid = dp.uid; assert.equal(dp.cost, 1); }
    assert.equal(SG.reserveOf(rs, 'p1')[0].n, round ? 0 : 7);
    rs.s.board[I(rs.s, 'b1')] = null;
    const evF = tick(rs);
    const fall = evF.find(e => e.t === 'sgFall');
    assert.ok(fall && fall.side === 'p1' && fall.cls === 'P');
    assert.equal(fall.returnAt, rs.t + X.RETURN.ms);
    ro = SG.reserveOf(rs, 'p1');
    assert.equal(ro[0].n, round ? 0 : 7, 'the fallen unit is away');
    assert.equal(ro[0].back.length, round ? 8 : 1, 'away units (round ≥ 1: the other pawns are parked)');
    assert.equal(ro[0].cost, round ? null : 1, 'the other pawns are still cheapest; none ready → cost null');
    const evB = until(rs, fall.returnAt, r => { const T = SG.turn(r); return T.phase === 'turn' && T.manual ? [{ side: T.side, kind: 'endTurn' }] : []; });
    const back = evB.find(e => e.t === 'sgReturn');
    assert.ok(back, 'returned');
    assert.equal(back.at, fall.returnAt);
    assert.equal(back.uid, fall.uid);
    assert.equal(back.cost, 1 + Math.min(round + 1, X.RETURN.maxUp) * X.RETURN.up);
    rs.reserve.p1.forEach(u => { if (u.cls === 'P' && u.uid !== fall.uid) u.backAt = 1e12; });
  }
  assert.equal(rs.reserve.p1.find(u => u.uid === uid).up, X.RETURN.maxUp, '+1 per fall, capped at +2');
  assert.equal(SG.costOf(rs, 'p1', 'P'), 1 + X.RETURN.maxUp);
});

test('a fallen rook goes back to the reserve: sgFall R, sgReturn at COST.R + 1, then it can be deployed like any unit', () => {
  const rs = mk(); toPlay(rs);
  rs.s.board[I(rs.s, 'a1')] = null;
  const fall = tick(rs).find(e => e.t === 'sgFall');
  assert.deepEqual([fall.side, fall.id, fall.cls], ['p1', 'p1-a1', 'R']);
  assert.ok(rs.eaten.p2.value === X.MATERIAL.R && rs.eaten.p2.n === 1, 'the rook counts 5 for p2');
  let ro = SG.reserveOf(rs, 'p1').find(x => x.cls === 'R');
  assert.deepEqual([ro.n, ro.back.length, ro.back[0].cost], [0, 1, X.COST.R + X.RETURN.up]);
  until(rs, fall.returnAt + 100, r => { const T = SG.turn(r); return T.phase === 'turn' && T.manual ? [{ side: T.side, kind: 'endTurn' }] : []; });
  ro = SG.reserveOf(rs, 'p1').find(x => x.cls === 'R');
  assert.deepEqual([ro.n, ro.cost], [1, X.COST.R + X.RETURN.up]);
  myTurn(rs, 'p1');
  rs.elix.p1 = 10 * X.ELIXIR.regenMs;
  const ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'R', sq: 'c2' }]);
  const dp = ev.find(e => e.t === 'sgDeploy');
  assert.ok(dp && dp.cls === 'R' && dp.cost === X.COST.R + X.RETURN.up);
  assert.equal(rs.s.board[I(rs.s, 'c2')].cls, 'R');
});

test('Manual (pilot off): the side waits for an order, its pieces act only by order, an order starts the beat in the same tick', () => {
  const rs = mk({ pilot: { p1: false }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }); toPlay(rs);
  assert.equal(SG.pilot(rs, 'p1'), false);
  tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'd2' }]);
  const ev = until(rs, 60000);
  ev.filter(e => e.t === 'beatStart' && e.side === 'p1').forEach(e => assert.equal(e.by, 'order', 'Manual never lets the brain act'));
  assert.ok(!ev.some(e => e.t === 'sgDeploy' && e.side === 'p1'), 'Manual never deploys by itself');
  const w = ev.find(e => e.t === 'waitOrder' && e.side === 'p1');
  assert.ok(w && w.ms === X.TURN.maxMs);
  assert.ok(ev.some(e => e.t === 'pass' && e.side === 'p1' && e.why === 'timeout' && e.n === w.n && e.at === w.at + X.TURN.maxMs));
  // an order during a wait → beatStart by:'order' in the same tick
  let w2 = null;
  for (let k = 0; k < 600 && !w2; k++) { const e = tick(rs).find(x => x.t === 'waitOrder' && x.side === 'p1'); if (e) w2 = e; }
  assert.ok(w2);
  const id = SG._.eligible(rs, 'p1', SG.turn(rs).n)[0];
  const sq = findSq(rs.s, id);
  const to = sq[0] + (+sq[1] + 1);
  const evO = tick(rs, [{ side: 'p1', kind: 'order', id, to }]);
  const bs = evO.find(e => e.t === 'beatStart');
  assert.ok(bs, 'the order starts a beat in the same tick it is accepted');
  assert.deepEqual([bs.side, bs.by, bs.actor, bs.n], ['p1', 'order', id, w2.n]);
});

test('win paths: regicide (immediate), timeKing beats material, timeEaten, overtime, a draw at clock + otMs, surrender; the result shape', () => {
  // the time tiebreaks: more King HP first, then more material eaten
  const tb = (prep) => { const r = mk({ clockMs: 3000 }); toPlay(r); prep(r); until(r, 3100); return r.over; };
  let o = tb(r => { r.s.board.find(p => p && p.id === 'p1-e1').hp = 1; r.eaten.p1.n = 3; r.eaten.p1.value = 15; });
  assert.deepEqual([o.winner, o.reason, o.late, o.kingKill], ['p2', 'timeKing', true, false], 'King HP beats material');
  assert.deepEqual(o.kingHp, { p1: 1, p2: 2 });
  o = tb(r => { r.eaten.p2.n = 1; r.eaten.p2.value = 3; });
  assert.deepEqual([o.winner, o.reason], ['p2', 'timeEaten']);
  assert.deepEqual([o.eaten.p2, o.eatenValue.p2, o.eatenValue.p1], [1, 3, 0]);
  o = tb(r => { r.eaten.p1.n = 3; r.eaten.p1.value = 3; r.eaten.p2.n = 1; r.eaten.p2.value = 5; });
  assert.deepEqual([o.winner, o.reason], ['p2', 'timeEaten'], 'value, not count');
  // equal at the clock → overtime; the first side ahead wins; nothing → a draw at clock + otMs
  let rs = mk({ clockMs: 3000 }); toPlay(rs);
  let ev = until(rs, 3000);
  assert.equal(rs.phase, 'ot');
  assert.ok(ev.some(e => e.t === 'sgPhase' && e.phase === 'ot' && e.at === 3000));
  rs.eaten.p2.n = 1; rs.eaten.p2.value = 1; tick(rs);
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
  // the result shape
  const res = SG.result(rs);
  ['winner', 'draw', 'reason', 't', 'kingHp', 'kingKill', 'eaten', 'eatenValue', 'firstBlood', 'late', 'holdMs', 'turns', 'stats'].forEach(k => assert.ok(k in res, k));
  assert.ok(!('towers' in res));
  ['kingBlows', 'kingKill', 'turns', 'moved', 'passes', 'timeouts', 'endTurns', 'decisions', 'deploys', 'chess'].forEach(k => assert.ok(k in res.stats.p1, 'stats.' + k));
  assert.deepEqual(Object.keys(SG.score(rs).p1).sort(), ['eaten', 'eatenValue', 'kingHp']);
  // the leader read
  rs = mk(); toPlay(rs);
  assert.equal(SG.leader(rs), null);
  rs.eaten.p1.value = 1;
  assert.deepEqual(SG.leader(rs), { side: 'p1', by: 'eaten' });
  rs.s.board.find(p => p && p.id === 'p1-e1').hp = 1;
  assert.deepEqual(SG.leader(rs), { side: 'p2', by: 'king' });
  // regicide in real AI-vs-AI play; a match always ends
  const reasons = {};
  for (let seed = 1; seed <= 12; seed++) {
    const r = SG.run({ seed, ai: { p1: 'warlord', p2: seed % 2 ? 'rookie' : 'veteran' }, human: [] }, {}, null, { noEvents: true });
    assert.ok(r.rs.over); assert.equal(r.rs.errors, 0);
    reasons[r.rs.over.reason] = (reasons[r.rs.over.reason] || 0) + 1;
    assert.ok(r.rs.t <= X.CLOCK.ms + X.CLOCK.otMs);
    if (r.rs.over.reason === 'regicide') { assert.equal(r.rs.over.kingKill, true); assert.equal(r.rs.over.kingHp[r.rs.over.winner === 'p1' ? 'p2' : 'p1'], 0); }
  }
  assert.ok(reasons.regicide >= 4, JSON.stringify(reasons));
  assert.ok(Object.keys(reasons).every(k => ['regicide', 'timeKing', 'timeEaten', 'ot', 'draw'].includes(k)), JSON.stringify(reasons));
});

test('regicide: a King at 1 HP out of grace falls to a landed blow and ends the match at once (kingKill, sgEnd regicide)', () => {
  let done = 0;
  for (let seed = 1; seed <= 30 && done < 3; seed++) {
    const rs = withSetup({ p1: [{ sq: 'd7', cls: 'Q' }] }, { seed }); toPlay(rs);
    rs.beat.n = rs.turn.n = 2 * (X.TURN.truce || 0) + 1;            // past the opening truce, still p1's turn
    rs.s.board.find(p => p && p.id === 'p2-e8').hp = 1;
    const qid = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'Q').id;
    let ev = tick(rs, [{ side: 'p1', kind: 'order', id: qid, to: 'e8' }]);
    ev = ev.concat(until(rs, 8000));
    const f = ev.find(e => e.t === 'rtFight' && e.attId === qid && e.defId === 'p2-e8');
    if (!f || !(f.dmgDef > 0)) continue;
    done++;
    assert.deepEqual([rs.over.winner, rs.over.reason, rs.over.kingKill], ['p1', 'regicide', true]);
    const end = ev.find(e => e.t === 'sgEnd');
    assert.ok(end && end.reason === 'regicide' && end.kingKill === true && end.at === f.at);
    assert.equal(rs.stats.p1.kingKill, 1);
    assert.ok(!ev.some(e => e.t === 'sgFirstBlood' && e.victimId === 'p2-e8'), 'a King kill is not first blood');
  }
  assert.ok(done >= 1);
});

test('event contract: a fresh seed-7 run emits every sample type of tests/fixtures/siege-events.json with the same fields and the same hash', () => {
  const fx = require('./fixtures/siege-events.json');
  const pol = (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 20000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 50000) out.push({ kind: 'pilot', on: true });
    return out;
  };
  const r = SG.run({ seed: 7, armies: fx.armies, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: pol });
  assert.equal(SG.hash(r.rs), fx.hash, 'the engine changed: regenerate tests/fixtures/siege-events.json (node tools/siege-sim.js fixture)');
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
  ['sgPhase', 'turnStart', 'turnEnd', 'turnIdle', 'waitOrder', 'sgDeploy', 'sgElixir', 'rtDrop', 'beatStart', 'beatEnd', 'rtFight', 'rtMove', 'sgEnd']
    .forEach(t => assert.ok(fx.samples[t], 'fixture has ' + t));
  ['pass', 'pass_timeout', 'turnEnd_timeout', 'pass_endTurn', 'turnEnd_endTurn', 'sgFall', 'sgReturn', 'sgFirstBlood', 'sgPhase_rush', 'sgPhase_ot',
    'beatEnd_cut', 'rtReject', 'sgEnd_timeKing', 'sgEnd_timeEaten'].forEach(k => assert.ok(fx.samples[k] || fx.more.samples[k], 'fixture covers ' + k));
  ['turnStart', 'turnEnd', 'turnIdle', 'pass_timeout'].forEach(k => {
    const s = fx.samples[k] || fx.more.samples[k];
    ({ turnStart: ['side', 'n', 'canDeploy', 'canMove', 'elixir', 'manual', 'maxAt', 'truce'], turnEnd: ['side', 'n', 'deployed', 'deploy', 'moved', 'why'],
      turnIdle: ['side', 'n', 'ms', 'k', 'left'], pass_timeout: ['side', 'n', 'why'] })[k].forEach(f => assert.ok(f in s, k + '.' + f));
  });
  const end = fx.samples.sgEnd;
  ['winner', 'reason', 'kingHp', 'kingKill', 'eaten', 'eatenValue', 'turns'].forEach(f => assert.ok(f in end, 'sgEnd.' + f));
  assert.ok(!r.events.some(e => /^(rtThreat|sgTower|sgTowerHit|sgTowerDown|sgKeep)$/.test(e.t)), 'no tower events');
  assert.ok(!r.events.some(e => e.t === 'beatStart' && e.kind === 'shot'), 'no shot beats');
  assert.equal(r.rs.over.reason, fx.over.reason);
});

test('determinism: same seed + inputs → same hash; replay(cfg, log) with orders, pilot flips and endTurn → the same hash', () => {
  const pol = (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 15000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 36000) out.push({ kind: 'pilot', on: true });
    const T = SG.turn(rs);
    if (rs.t > 15000 && rs.t < 36000 && T.side === side && T.phase === 'turn' && T.manual && rs.t - T.startAt === 2500) out.push({ kind: 'endTurn' });
    return out;
  };
  for (const seed of [3, 11, 29]) {
    const cfg = { seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] };
    const a = SG.run(cfg, { p1: pol }, null, { noEvents: true }), b = SG.run(cfg, { p1: pol }, null, { noEvents: true });
    assert.equal(SG.hash(a.rs), SG.hash(b.rs));
    ['pilot', 'order', 'deploy', 'endTurn'].forEach(k => assert.ok(a.rs.log.some(x => x.kind === k), 'seed ' + seed + ' logged ' + k));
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
