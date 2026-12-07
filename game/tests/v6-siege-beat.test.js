'use strict';
/* V6 «Осада» / Siege — the global beat queue (§2.7, AMENDED 2026-12-06): one action at a time. Over full AI-vs-AI runs and the
   fixture run: ≤ 1 live fight, never two rtMove / rtFight in one tick, every action at the actAt of its beatStart, beatStart /
   beatEnd alternate, durations equal the knobs, sides alternate except across a pass, instant passes, no pass spam; a ready
   tower shot with a target takes its side's slot first (before an order, the brain or a strong attack) and aims adjacent
   first (the enemy striking a tower / the King), then its lines; deploys take no slot and a
   new piece never acts in the slot it landed in; the AI holds deploys during a fight; a move's square is reserved; the clock
   can cut a cue. */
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
function withSetup(extra, cfg) {
  const orig = D.siegeLineup;
  D.siegeLineup = () => { const o = orig(); ['p1', 'p2'].forEach(sd => { o[sd] = o[sd].concat(extra[sd] || []); }); return o; };
  try { return SG.create(cfg); } finally { D.siegeLineup = orig; }
}
const other = s => (s === 'p1' ? 'p2' : 'p1');
function ready(rs, id) { rs.bars[id] = { readyAt: 0, dur: 2000, hold: 0, stag: 0, pre: null }; }

/** every queue invariant over one run's event list */
function checkRun(events, label) {
  let open = null, lastSlot = null, passRun = 0, maxPassRun = 0;
  const actsByAt = {}, slots = [];
  for (let k = 0; k < events.length; k++) {
    const e = events[k];
    if (e.t === 'rtMove' || e.t === 'rtFight') {
      actsByAt[e.at] = (actsByAt[e.at] || 0) + 1;
      assert.ok(actsByAt[e.at] <= 1, label + ': two actions at ' + e.at);
      assert.ok(open, label + ': ' + e.t + ' outside a beat at ' + e.at);
      assert.equal(e.at, open.actAt, label + ': action at actAt');
      if (e.t === 'rtMove') { assert.equal(open.kind, 'move'); assert.equal(e.id, open.actor); }
      else { assert.ok(open.kind === 'fight' || open.kind === 'shot'); assert.equal(e.attId, open.actor); }
    }
    if (e.t === 'beatStart') {
      assert.equal(open, null, label + ': beatStart while a beat is open (n ' + e.n + ')');
      assert.equal(e.cueMs, KB.cueMs);
      assert.equal(e.durMs, e.kind === 'move' ? KB.moveMs : KB.fightMs, label + ': durMs ' + e.kind);
      assert.equal(e.actAt, e.at + KB.cueMs);
      assert.equal(e.endAt, e.actAt + e.durMs);
      open = e;
    }
    if (e.t === 'beatEnd') {
      assert.ok(open && open.n === e.n && open.actor === e.actor && open.kind === e.kind, label + ': beatEnd matches its beatStart');
      if (e.result === 'done') { assert.equal(e.at, open.endAt); assert.equal(e.nextAt, open.endAt + KB.gapMs); }
      else if (e.result === 'stale') { assert.equal(e.at, open.actAt); assert.equal(e.nextAt, e.at); }
      else assert.equal(e.result, 'cut');
      open = null;
    }
    if (e.t === 'beatStart' || e.t === 'pass' || e.t === 'waitOrder') {
      const isNew = !lastSlot || e.n !== lastSlot.n;
      if (isNew) {
        if (lastSlot) {
          assert.equal(e.n, lastSlot.n + 1, label + ': slot numbers step by 1');
          if (lastSlot.t === 'beatStart') assert.equal(e.side, other(lastSlot.side), label + ': sides alternate after a beat (n ' + e.n + ')');
          if (lastSlot.t === 'pass' && lastSlot.why === 'nothing' && passRun === 1) assert.equal(e.at, lastSlot.at, label + ': the other side opens in the same tick as a pass');
        }
        slots.push(e);
      } else assert.ok(lastSlot.t === 'waitOrder' && e.side === lastSlot.side, label + ': one slot, one side');
      if (e.t === 'pass') { passRun++; maxPassRun = Math.max(maxPassRun, passRun); } else passRun = 0;
      if (e.t === 'pass' && e.why === 'noOrder') assert.ok(lastSlot.t === 'waitOrder' && e.at === lastSlot.at + KB.waitMs && e.n === lastSlot.n, label + ': pass noOrder after exactly waitMs');
      lastSlot = e;
    }
  }
  assert.ok(maxPassRun <= 2, label + ': ≤ 2 consecutive passes');
  return slots;
}

test('AI vs AI (3 levels × 10 seeds) and the fixture run: one action at a time, every queue invariant holds', () => {
  let beats = 0;
  for (const lvl of LEVELS) {
    for (let seed = 1; seed <= 10; seed++) {
      let live = 0;
      const r = SG.run({ seed: seed * 13, ai: { p1: lvl, p2: LEVELS[(seed + 1) % 3] }, human: [] }, {}, null, { onStep: (rs) => {
        let n = 0; rs.fights.forEach(f => { if (f.until > rs.t) n++; }); if (n > live) live = n;
      } });
      assert.ok(live <= 1, 'live fights ' + live);
      beats += checkRun(r.events, lvl + '/' + seed).length;
      // the AI holds its deploys while a fight / shot plays out
      const acted = r.events.filter(e => e.t === 'beatStart' && e.kind !== 'move' && r.events.some(x => (x.t === 'rtFight') && x.at === e.actAt && x.attId === e.actor));
      r.events.filter(e => e.t === 'sgDeploy').forEach(d => {
        acted.forEach(b => assert.ok(!(d.at > b.actAt && d.at <= b.endAt), 'AI deploy during a fight act phase at ' + d.at));
      });
    }
  }
  assert.ok(beats > 1000);
  const fx = require('./fixtures/siege-events.json');
  const pol = (rs, side) => { const out = A.policies.realistic(rs, side); if (rs.t === 20000) out.push({ kind: 'pilot', on: false }); if (rs.t === 30000) out.push({ kind: 'pilot', on: true }); return out; };
  const r = SG.run({ seed: 7, armies: fx.armies, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: pol });
  checkRun(r.events, 'fixture');
  checkRun(fx.beats.events, 'fixture beats timeline');
});

test('deploys take no slot, are accepted in any beat phase, and a new piece never acts in the slot it landed in', () => {
  const phases = {};
  for (let seed = 1; seed <= 6; seed++) {
    const r = SG.run({ seed, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: 'realistic' }, null, { onStep: (rs, evs) => {
      evs.forEach(e => { if (e.t === 'sgDeploy' && e.side === 'p1') phases[rs.beat.phase] = (phases[rs.beat.phase] || 0) + 1; });
    } });
    const ev = r.events, slotAt = [];
    ev.forEach(e => { if (e.t === 'beatStart' || e.t === 'pass' || e.t === 'waitOrder') slotAt.push([e.at, e.n]); });
    ev.filter(e => e.t === 'rtStatus' && e.st === 'land' && !e.on).forEach(l => {
      let n0 = 0; slotAt.forEach(([at, n]) => { if (at < l.at && n > n0) n0 = n; });
      ev.filter(e => e.t === 'beatStart' && e.actor === l.id).forEach(b => assert.ok(b.n > n0, l.id + ' acted in slot ' + b.n + ' it landed in (' + n0 + ')'));
    });
    // a deploy takes no slot: no slot event shares a tick with a deploy unless the queue was due anyway (slots stay consecutive)
    checkRun(ev, 'deploys ' + seed);
  }
  assert.ok((phases.cue || 0) + (phases.act || 0) > 0 && (phases.gap || 0) + (phases.act || 0) > 0, JSON.stringify(phases));
});

test('slot choice: a ready tower shot with a target takes the slot first — before an order and the brain; the order runs next slot', () => {
  // p1: tower c1 sees a p2 pawn on c4; a p1 pawn on a2 can only step forward
  const rs = withSetup({ p1: [{ sq: 'a2', cls: 'P' }], p2: [{ sq: 'c4', cls: 'P' }] }, { seed: 3, ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  while (rs.phase === 'count') tick(rs);
  const pawn = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'P').id;
  ready(rs, pawn);
  let c = SG._.choose(rs, 'p1', rs.beat.n + 1, [], true);
  assert.deepEqual([c.kind, c.by, c.id], ['shot', 'tower', 'p1-c1'], 'a ready shot beats a plain move');
  // an order on the pawn: the shot still takes the slot, the order waits (kept) for the side's next slot
  SG.step(rs, [{ side: 'p1', kind: 'order', id: pawn, to: 'a3', tick: rs.tick + 1, seq: ++SEQ }]);
  assert.ok(rs.orders[pawn], 'the order is queued');
  c = SG._.choose(rs, 'p1', rs.beat.n + 1, [], true);
  assert.deepEqual([c.kind, c.by], ['shot', 'tower'], 'the ready shot comes before the order');
  rs.towerT['p1-c1'].readyAt = rs.t + 60000;                       // the tower reloads: the order takes the next slot
  c = SG._.choose(rs, 'p1', rs.beat.n + 1, [], true);
  assert.deepEqual([c.by, c.id], ['order', pawn]);
  // even a blow on a 1-HP King waits for the ready shot; once the tower is reloading the queen strikes
  const rs2 = withSetup({ p1: [{ sq: 'd7', cls: 'Q' }], p2: [{ sq: 'c4', cls: 'P' }] }, { seed: 3, ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  while (rs2.phase === 'count') tick(rs2);
  const q = rs2.s.board.find(p => p && p.side === 'p1' && p.cls === 'Q').id;
  ready(rs2, q);
  rs2.s.board.find(p => p && p.id === 'p2-e8').hp = 1;
  c = SG._.choose(rs2, 'p1', rs2.beat.n + 1, [], true);
  assert.deepEqual([c.kind, c.id], ['shot', 'p1-c1']);
  rs2.towerT['p1-c1'].readyAt = rs2.t + 60000;
  c = SG._.choose(rs2, 'p1', rs2.beat.n + 1, [], true);
  assert.deepEqual([c.kind, c.id, c.targetId], ['fight', q, 'p2-e8']);
  // Manual: the same — a ready shot first
  const rs3 = withSetup({ p1: [{ sq: 'a2', cls: 'P' }], p2: [{ sq: 'c4', cls: 'P' }] }, { seed: 3, ai: { p1: null, p2: null }, human: ['p1', 'p2'], pilot: { p1: false } });
  while (rs3.phase === 'count') tick(rs3);
  c = SG._.choose(rs3, 'p1', rs3.beat.n + 1, [], true);
  assert.deepEqual([c.kind, c.by], ['shot', 'tower']);
});

test('tower target: adjacent first, then the lines; among adjacent the enemy that strikes an own tower / the King first', () => {
  // c4 pawn on the line (3 away), b2 knight (adjacent, threatens nothing of p1), d2 pawn (adjacent, strikes c1 and e1)
  const rs = withSetup({ p2: [{ sq: 'c4', cls: 'P' }, { sq: 'b2', cls: 'N' }, { sq: 'd2', cls: 'P' }] }, { seed: 5, ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  while (rs.phase === 'count') tick(rs);
  let sh = SG._.towerShots(rs, 'p1').find(x => x.id === 'p1-c1');
  assert.equal(sh.act.to, 'd2'); assert.equal(sh.adj, true); assert.equal(sh.threat, true);
  // without the threat, the more valuable adjacent knight; without adjacent ones, the line
  const rs2 = withSetup({ p2: [{ sq: 'c4', cls: 'P' }, { sq: 'b2', cls: 'N' }] }, { seed: 5, ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  while (rs2.phase === 'count') tick(rs2);
  sh = SG._.towerShots(rs2, 'p1').find(x => x.id === 'p1-c1');
  assert.equal(sh.act.to, 'b2'); assert.equal(sh.adj, true);
  const rs3 = withSetup({ p2: [{ sq: 'c4', cls: 'P' }] }, { seed: 5, ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  while (rs3.phase === 'count') tick(rs3);
  sh = SG._.towerShots(rs3, 'p1').find(x => x.id === 'p1-c1');
  assert.equal(sh.act.to, 'c4'); assert.equal(sh.adj, false);
});

test('a move\'s destination is reserved for deploys during its cue', () => {
  const rs = withSetup({ p1: [{ sq: 'b1', cls: 'P' }] }, { seed: 4, ai: { p1: null, p2: null }, human: ['p1', 'p2'], pilot: { p1: false } });
  while (rs.phase === 'count') tick(rs);
  const pawn = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'P').id;
  ready(rs, pawn);
  let bs = null;
  for (let k = 0; k < 60 && !bs; k++) {
    const ev = tick(rs, k === 0 ? [{ side: 'p1', kind: 'order', id: pawn, to: 'b2' }] : []);
    bs = ev.find(e => e.t === 'beatStart' && e.actor === pawn);
  }
  assert.ok(bs && bs.kind === 'move' && bs.to === 'b2');
  assert.equal(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' }), 'reserved');
  while (rs.t < bs.actAt) tick(rs);
  assert.ok(['reserved', 'occupied'].includes(SG.validate(rs, { side: 'p1', kind: 'deploy', cls: 'P', sq: 'b2' })), 'still blocked while it walks');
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
    } else if (end.holdMs > 0) {
      held++;
      assert.equal(end.holdMs, lastStart.endAt - end.at);
    }
  }
  assert.ok(cut > 0 && held > 0, 'cut ' + cut + ' held ' + held);
});
