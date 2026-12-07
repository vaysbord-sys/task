'use strict';
/* «Осада» / Siege V7 — the turn structure: a turn = an optional deploy (at most one unit, own turn only) + ONE move or attack; the
   turn ends when that beat ends. Over full AI-vs-AI runs, Auto-pilot runs and the fixture run: turnStart / turnEnd pair up with
   n + 1 each time, sides alternate (except the idle rule), ≤ 1 sgDeploy and ≤ 1 beatStart per turn, a deploy only before the
   move, a unit never acts in the turn it landed in, every action at the actAt of its beatStart, ≤ 1 live fight, durations equal
   the knobs, the opening truce has no attacks. Also: deploys outside the own turn are refused ('turn'), a second deploy is
   refused ('deployed'), {kind:'endTurn'}, the Manual idle hints (turnIdle after idleHintMs, then every idleEveryMs) and the
   timeout pass after turnMaxMs, the Auto think times, a move's square reserved during its cue, and the clock cutting a cue. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
require('../js/rt.js');
const SG = require('../js/siege.js').siege;
const A = require('../js/ai-siege.js').aisiege;
const D = BC.data, U = BC.util, X = D.SIEGE_V6;
const KB = SG.beatKnobs();
const LEVELS = ['rookie', 'veteran', 'warlord'];

let SEQ = 0;
function tick(rs, inputs) { return SG.step(rs, (inputs || []).map(x => Object.assign({ tick: rs.tick + 1, seq: ++SEQ }, x))).events; }
function toPlay(rs) { const ev = []; while (rs.phase === 'count') ev.push(...tick(rs)); return ev; }
function until(rs, ms, inp) { const ev = []; while (!rs.over && rs.t < ms) ev.push(...tick(rs, inp ? inp(rs) : [])); return ev; }
function withSetup(extra, cfg, drop) {
  const orig = D.siegeLineup;
  D.siegeLineup = () => { const o = orig(); ['p1', 'p2'].forEach(sd => { o[sd] = o[sd].filter(x => !(drop || []).includes(x.sq)).concat(extra[sd] || []); }); return o; };
  try { return SG.create(cfg); } finally { D.siegeLineup = orig; }
}
const other = s => (s === 'p1' ? 'p2' : 'p1');
const mk = o => SG.create(Object.assign({ seed: 9, ai: { p1: null, p2: null }, human: ['p1', 'p2'] }, o || {}));
/** advance until `side` has an open turn (both sides Manual: the other side ends its turns) */
function myTurn(rs, side) {
  const ev = [];
  for (let k = 0; k < 600; k++) {
    const T = SG.turn(rs);
    if (T.side === side && T.phase === 'turn') return ev;
    ev.push(...tick(rs, T.phase === 'turn' && T.side !== side && T.manual ? [{ side: T.side, kind: 'endTurn' }] : []));
  }
  throw new Error('no turn for ' + side);
}

/** every turn invariant over one run's event list → the turns */
function checkRun(events, label) {
  let turn = null, beat = null, last = null, lastEnds = [];
  const actsByAt = {}, turns = [];
  for (let k = 0; k < events.length; k++) {
    const e = events[k], L = label + ' @' + e.at + ' ';
    if (e.t === 'turnStart') {
      assert.equal(turn, null, L + 'turnStart while turn ' + (turn && turn.n) + ' is open');
      if (last) {
        assert.equal(e.n, last.n + 1, L + 'turn numbers step by 1');
        if (e.side === last.side) {
          const two = lastEnds.slice(-2);
          assert.ok(two.length === 2 && two.every(x => !x.moved && !x.deployed), L + 'same side twice only after two empty turns (idle)');
        }
      }
      assert.equal(e.truce, e.n <= (X.TURN.truce || 0), L + 'truce flag');
      turn = { n: e.n, side: e.side, start: e, deploys: [], beats: 0, manual: e.manual, passWhy: null };
      last = turn; turns.push(turn);
    }
    if (e.t === 'sgDeploy') {
      assert.ok(turn, L + 'a deploy outside a turn');
      assert.equal(e.side, turn.side, L + 'a deploy by the side whose turn it is');
      assert.equal(e.n, turn.n, L + 'sgDeploy.n');
      assert.equal(turn.beats, 0, L + 'a deploy only before the move');
      turn.deploys.push(e);
      assert.ok(turn.deploys.length <= 1, L + 'one deploy per turn');
    }
    if (e.t === 'beatStart') {
      assert.ok(turn && !beat, L + 'beatStart outside a turn / during a beat');
      assert.deepEqual([e.side, e.n], [turn.side, turn.n], L + 'beatStart belongs to the turn');
      assert.ok(!turn.deploys.some(d => d.id === e.actor), L + 'a unit deployed this turn moved');
      assert.ok(e.kind === 'move' || e.kind === 'fight', L + e.kind);
      if (turn.n <= (X.TURN.truce || 0)) assert.equal(e.kind, 'move', L + 'no attack in the truce');
      assert.equal(e.cueMs, KB.cueMs);
      assert.equal(e.durMs, e.kind === 'move' ? Math.min(X.BEAT.moveMaxMs || 1800, KB.moveMs + (KB.moveStepMs || 0) * Math.max(0, e.path.length - 2)) : KB.fightMs, L + 'durMs');
      assert.equal(e.actAt, e.at + KB.cueMs); assert.equal(e.endAt, e.actAt + e.durMs);
      if (!turn.manual && e.by === 'brain') assert.ok(e.side === 'p1' || e.side === 'p2');
      turn.beats++; beat = e;
    }
    if (e.t === 'rtMove' || e.t === 'rtFight') {
      actsByAt[e.at] = (actsByAt[e.at] || 0) + 1;
      assert.ok(actsByAt[e.at] <= 1, L + 'two actions in one tick');
      assert.ok(beat, L + e.t + ' outside a beat');
      assert.equal(e.at, beat.actAt, L + 'action at actAt');
      assert.equal(e.t === 'rtMove' ? e.id : e.attId, beat.actor);
    }
    if (e.t === 'beatEnd') {
      assert.ok(beat && beat.n === e.n && beat.actor === e.actor, L + 'beatEnd matches');
      if (e.result === 'done') { assert.equal(e.at, beat.endAt); assert.equal(e.nextAt, beat.endAt + KB.gapMs); }
      else if (e.result === 'stale') assert.equal(e.at, beat.actAt);
      else assert.equal(e.result, 'cut');
      beat = null;
    }
    if (e.t === 'turnIdle') { assert.ok(turn && turn.manual && e.side === turn.side && e.n === turn.n, L + 'turnIdle in a Manual turn'); }
    if (e.t === 'pass') { assert.ok(turn && e.n === turn.n && e.side === turn.side && turn.beats === 0, L + 'pass'); turn.passWhy = e.why; }
    if (e.t === 'turnEnd') {
      assert.ok(turn && e.n === turn.n && e.side === turn.side, L + 'turnEnd matches its turnStart');
      assert.equal(e.deployed, turn.deploys.length === 1, L + 'turnEnd.deployed');
      assert.ok(['move', 'noMove', 'timeout', 'endTurn', 'stale', 'over'].includes(e.why), L + e.why);
      if (turn.passWhy) assert.equal(e.why, turn.passWhy);
      if (e.why === 'move') assert.ok(e.moved && turn.beats === 1, L + 'a move turn moved');
      if (['noMove', 'timeout', 'endTurn'].includes(e.why)) assert.equal(e.moved, false);
      if (e.why === 'timeout') assert.equal(e.at, turn.start.at + X.TURN.maxMs, L + 'timeout after turnMaxMs');
      lastEnds.push(e); turn = null;
    }
  }
  return turns;
}

test('AI vs AI (3 levels × 10 seeds), Auto pilot vs AI and the fixture run: every turn invariant holds', () => {
  let turns = 0, deployTurns = 0;
  for (const lvl of LEVELS) {
    for (let seed = 1; seed <= 10; seed++) {
      let live = 0;
      const r = SG.run({ seed: seed * 13, ai: { p1: lvl, p2: LEVELS[(seed + 1) % 3] }, human: [] }, {}, null, { onStep: (rs) => {
        let n = 0; rs.fights.forEach(f => { if (f.until > rs.t) n++; }); if (n > live) live = n;
      } });
      assert.ok(live <= 1, 'live fights ' + live);
      const t = checkRun(r.events, lvl + '/' + seed);
      turns += t.length; deployTurns += t.filter(x => x.deploys.length).length;
      assert.equal(r.rs.errors, 0);
    }
  }
  assert.ok(turns > 600, 'turns ' + turns);
  assert.ok(deployTurns > 200, 'turns with a deploy ' + deployTurns);
  for (let seed = 1; seed <= 4; seed++) checkRun(SG.run({ seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, {}).events, 'auto/' + seed);
  for (let seed = 1; seed <= 4; seed++) checkRun(SG.run({ seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: 'realistic' }).events, 'realistic/' + seed);
  const fx = require('./fixtures/siege-events.json');
  const pol = (rs, side) => { const out = A.policies.realistic(rs, side); if (rs.t === 20000) out.push({ kind: 'pilot', on: false }); if (rs.t === 50000) out.push({ kind: 'pilot', on: true }); return out; };
  checkRun(SG.run({ seed: 7, armies: fx.armies, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: pol }).events, 'fixture');
});

test('deploy only in the own turn and before the move; at most one per turn (rtReject turn / deployed)', () => {
  const rs = mk({ pilot: { p1: false, p2: false } }); toPlay(rs);
  let T = SG.turn(rs);
  assert.deepEqual([T.side, T.phase, T.n, T.manual, T.canDeploy, T.truce], ['p1', 'turn', 1, true, true, true]);
  // p2 cannot deploy in p1's turn
  let ev = tick(rs, [{ side: 'p2', kind: 'deploy', cls: 'P', sq: 'b7' }]);
  assert.ok(ev.some(e => e.t === 'rtReject' && e.side === 'p2' && e.why === 'turn' && e.cls === 'P' && e.sq === 'b7'));
  // p1 deploys one pawn; a second deploy is refused
  ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }]);
  const d = ev.find(e => e.t === 'sgDeploy');
  assert.ok(d && d.n === 1 && d.side === 'p1');
  T = SG.turn(rs);
  assert.deepEqual(T.deployed, { cls: 'P', sq: 'b2', id: d.id }); assert.equal(T.canDeploy, false);
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'c2' }), 'deployed');
  ev = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'c2' }]);
  assert.ok(ev.some(e => e.t === 'rtReject' && e.why === 'deployed'));
  // the move (a rook order) starts the beat: from then on a deploy is refused with 'turn'
  ev = tick(rs, [{ side: 'p1', kind: 'order', id: 'p1-a1', to: 'a3' }]);
  const bs = ev.find(e => e.t === 'beatStart');
  assert.ok(bs && bs.actor === 'p1-a1' && bs.by === 'order' && bs.n === 1);
  assert.equal(SG.turn(rs).phase, 'move');
  rs.turn.deployed = null;                                        // even without the deploy used, the move closes the deploy window
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'c2' }), 'turn');
  rs.turn.deployed = { cls: 'P', sq: 'b2', id: d.id };
  ev = until(rs, bs.endAt + 1);
  const te = ev.find(e => e.t === 'turnEnd');
  assert.deepEqual([te.side, te.n, te.deployed, te.moved, te.why], ['p1', 1, true, true, 'move']);
  assert.deepEqual(te.deploy, { cls: 'P', sq: 'b2', id: d.id });
  assert.equal(te.at, bs.endAt, 'the turn ends when its beat ends');
});

test('a unit deployed this turn cannot move this turn (not eligible, ready 0, its order waits); it can in the side\'s next turn', () => {
  const rs = mk({ pilot: { p1: false, p2: false } }); toPlay(rs);
  rs.elix.p1 = 10 * X.ELIXIR.regenMs;
  const d = tick(rs, [{ side: 'p1', kind: 'deploy', cls: 'N', sq: 'c3' }]).find(e => e.t === 'sgDeploy');
  assert.ok(d);
  const n = SG.turn(rs).n;
  assert.ok(!SG._.eligible(rs, 'p1', n).includes(d.id), 'not eligible in its own turn');
  assert.equal(SG.ready(rs, d.id), 0);
  // an order for the new knight is accepted as an order but never starts a beat this turn
  const ev = until(rs, rs.t + 3000, r => (r.t === 300 ? [{ side: 'p1', kind: 'order', id: d.id, to: 'd5' }] : []));
  assert.ok(!ev.some(e => e.t === 'beatStart' && e.actor === d.id), 'the new unit moved in its own turn');
  assert.equal(SG.turn(rs).n, n, 'still the same turn (Manual waits)');
  tick(rs, [{ side: 'p1', kind: 'endTurn' }]);
  myTurn(rs, 'p1');
  assert.ok(SG.turn(rs).n > n);
  assert.ok(SG._.eligible(rs, 'p1', SG.turn(rs).n).includes(d.id), 'eligible in the next own turn');
  assert.equal(SG.ready(rs, d.id), 1);
});

test('{kind:"endTurn"}: only in the own turn; pass + turnEnd why endTurn in the same tick; the other side starts at once (after gapMs with a deploy)', () => {
  const rs = mk({ pilot: { p1: false, p2: false } }); toPlay(rs);
  assert.equal(SG.validate(rs, { side: 'p2', kind: 'endTurn' }), 'turn');
  let ev = tick(rs, [{ side: 'p2', kind: 'endTurn' }]);
  assert.ok(ev.some(e => e.t === 'rtReject' && e.kind === 'endTurn' && e.why === 'turn'));
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'endTurn' }), null);
  ev = tick(rs, [{ side: 'p1', kind: 'endTurn' }]);
  const p = ev.find(e => e.t === 'pass'), te = ev.find(e => e.t === 'turnEnd'), ts = ev.find(e => e.t === 'turnStart');
  assert.deepEqual([p.side, p.n, p.why], ['p1', 1, 'endTurn']);
  assert.deepEqual([te.side, te.n, te.deployed, te.moved, te.why], ['p1', 1, false, false, 'endTurn']);
  assert.ok(ts && ts.side === 'p2' && ts.n === 2 && ts.at === te.at, 'the other side opens in the same tick');
  assert.equal(rs.stats.p1.endTurns, 1);
  assert.ok(rs.log.some(x => x.kind === 'endTurn' && x.side === 'p1'), 'endTurn is logged for replays');
  // with a deploy first, the next turn starts gapMs later
  tick(rs, [{ side: 'p2', kind: 'deploy', cls: 'P', sq: 'b7' }]);
  ev = tick(rs, [{ side: 'p2', kind: 'endTurn' }]);
  const te2 = ev.find(e => e.t === 'turnEnd');
  assert.ok(te2 && te2.deployed && te2.why === 'endTurn');
  ev = until(rs, te2.at + KB.gapMs + 1);
  assert.equal(ev.find(e => e.t === 'turnStart').at, te2.at + KB.gapMs);
  SG.surrender(rs, 'p1');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'endTurn' }), 'over');
});

test('Manual waits: turnIdle after idleHintMs then every idleEveryMs, a deploy restarts the hint, the turn passes after turnMaxMs (timeout)', () => {
  assert.equal(KB.idleHintMs, 5000); assert.equal(KB.idleEveryMs, 7000); assert.equal(KB.turnMaxMs, 20000);
  let rs = mk({ pilot: { p1: false }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] });
  const ev0 = toPlay(rs);
  const w = ev0.find(e => e.t === 'waitOrder');
  assert.deepEqual([w.side, w.n, w.until, w.ms], ['p1', 1, X.TURN.maxMs, X.TURN.maxMs]);
  let ev = until(rs, X.TURN.maxMs + 100);
  const idles = ev.filter(e => e.t === 'turnIdle' && e.n === 1);
  assert.deepEqual(idles.map(e => [e.at, e.ms, e.k]), [[5000, 5000, 1], [12000, 12000, 2], [19000, 19000, 3]]);
  assert.equal(idles[0].left, X.TURN.maxMs - 5000);
  const pt = ev.find(e => e.t === 'pass' && e.n === 1), te = ev.find(e => e.t === 'turnEnd' && e.n === 1);
  assert.deepEqual([pt.why, pt.at, te.why, te.moved], ['timeout', X.TURN.maxMs, 'timeout', false]);
  assert.equal(rs.stats.p1.timeouts, 1);
  assert.ok(ev.some(e => e.t === 'turnStart' && e.side === 'p2' && e.n === 2), 'the AI plays on');
  // a deploy at 3 s restarts the idle clock: the first hint comes at 8 s; the timeout stays 20 s after the turn start
  rs = mk({ pilot: { p1: false }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }); toPlay(rs);
  ev = until(rs, X.TURN.maxMs + 100, r => (r.t === 2900 ? [{ side: 'p1', kind: 'deploy', cls: 'P', sq: 'd2' }] : []));
  assert.ok(ev.some(e => e.t === 'sgDeploy' && e.at === 3000));
  assert.equal(ev.filter(e => e.t === 'turnIdle' && e.n === 1)[0].at, 8000);
  assert.equal(ev.find(e => e.t === 'pass' && e.n === 1).at, X.TURN.maxMs);
  // SG.turn exposes the clocks
  rs = mk({ pilot: { p1: false }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }); toPlay(rs);
  until(rs, 1000);
  const T = SG.turn(rs);
  assert.deepEqual([T.manual, T.maxAt, T.idleAt, T.left], [true, X.TURN.maxMs, 5000, X.TURN.maxMs - 1000]);
});

test('Auto: think, deploy, think, move — the Auto pilot of a human waits ≥ humanDeployMs before it deploys and ≥ think.move after', () => {
  const r = SG.run({ seed: 21, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, {}, 120000);
  const ev = r.events, th = X.TURN.think;
  let checked = 0, open = null, dep = null;
  ev.forEach(e => {
    if (e.t === 'turnStart') { open = e; dep = null; }
    if (e.t === 'sgDeploy' && open) dep = e;
    if (e.t === 'beatStart' && open && open.side === 'p1' && e.at < X.CLOCK.rushAt) {
      if (dep) {
        assert.ok(dep.at - open.at >= Math.max(th.auto.deploy, X.TURN.humanDeployMs), 'deploy think ' + (dep.at - open.at));
        assert.ok(e.at - dep.at >= th.auto.move, 'move think ' + (e.at - dep.at));
        checked++;
      } else assert.ok(e.at - open.at >= th.auto.move, 'move think without a deploy');
    }
    if (e.t === 'beatStart' && open && open.side === 'p2' && dep && e.at < X.CLOCK.rushAt) assert.ok(e.at - dep.at >= th.veteran.move);
  });
  assert.ok(checked >= 3, 'turns with deploy + move ' + checked);
  assert.ok(!ev.some(e => e.t === 'waitOrder'), 'Auto never waits');
});

test('the opening truce: turns 1..TURN.truce have no attack (even an order), turnStart.truce is set', () => {
  const rs = withSetup({ p1: [{ sq: 'd6', cls: 'Q' }] }, { seed: 3, ai: { p1: null, p2: null }, human: ['p1', 'p2'], pilot: { p1: false, p2: false } });
  const ev = toPlay(rs);
  assert.equal(ev.find(e => e.t === 'turnStart').truce, true);
  const q = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'Q').id;
  const ev2 = until(rs, 2000, r => (r.t === 100 ? [{ side: 'p1', kind: 'order', id: q, to: 'e8' }] : []));
  assert.ok(!ev2.some(e => e.t === 'beatStart' && e.kind === 'fight'), 'no attack in the truce');
  tick(rs, [{ side: 'p1', kind: 'endTurn' }]);
  // the order waits through the truce and runs in the first turn after it
  const ev3 = [];
  for (let k = 0; k < 200 && !ev3.some(e => e.t === 'beatStart'); k++) {
    const T = SG.turn(rs);
    ev3.push(...tick(rs, T.phase === 'turn' && T.side === 'p2' ? [{ side: 'p2', kind: 'endTurn' }] : []));
  }
  const f = ev3.find(e => e.t === 'beatStart');
  assert.deepEqual([f.kind, f.actor, f.by, f.n], ['fight', q, 'order', (X.TURN.truce || 0) + 1]);
  assert.equal(ev3.filter(e => e.t === 'turnStart').pop().truce, false);
});

test('a move\'s destination is reserved during its cue', () => {
  const rs = withSetup({ p1: [{ sq: 'b1', cls: 'P' }] }, { seed: 4, ai: { p1: null, p2: null }, human: ['p1', 'p2'], pilot: { p1: false, p2: false } });
  toPlay(rs);
  const pawn = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'P').id;
  const bs = tick(rs, [{ side: 'p1', kind: 'order', id: pawn, to: 'b2' }]).find(e => e.t === 'beatStart' && e.actor === pawn);
  assert.ok(bs && bs.kind === 'move' && bs.to === 'b2');
  assert.equal(SG._.squareWhy(rs, 'p1', 'P', 'b2'), 'reserved');
  while (rs.t < bs.actAt) tick(rs);
  assert.ok(['reserved', 'occupied'].includes(SG._.squareWhy(rs, 'p1', 'P', 'b2')), 'still blocked while it walks');
});

test('the clock can cut a cue (beatEnd cut, holdMs 0); an end during an act phase reports holdMs = endAt − t', () => {
  let cut = 0, held = 0;
  for (let seed = 1; seed <= 300 && (!cut || !held); seed++) {
    const r = SG.run({ seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: 'realistic' });
    const end = r.events.find(e => e.t === 'sgEnd'), ev = r.events;
    const lastStart = ev.filter(e => e.t === 'beatStart').pop();
    const c = ev.find(e => e.t === 'beatEnd' && e.result === 'cut');
    if (c) {
      cut++;
      assert.equal(c.at, end.at); assert.equal(c.n, lastStart.n); assert.equal(end.holdMs, 0);
      assert.ok(end.at < lastStart.actAt, 'cut inside the cue');
      assert.ok(ev.some(e => e.t === 'turnEnd' && e.why === 'over' && e.at === end.at));
    } else if (end.holdMs > 0) {
      held++;
      assert.equal(end.holdMs, lastStart.endAt - end.at);
    }
  }
  assert.ok(cut > 0 && held > 0, 'cut ' + cut + ' held ' + held);
});
