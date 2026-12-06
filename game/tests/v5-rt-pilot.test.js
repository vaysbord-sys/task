'use strict';
/* The owner's V5 comments (2026-12-06) on the real-time engine (js/rt.js, js/ai-rt.js, D.RT_V5):
   - "make it slower twice": every tempo knob is double its V5 launch value (the table below is the launch table);
   - "full chess armies": 16 v 16 in the standard setup; drop cards are refused cleanly at 16 and the hand still cycles;
   - the play auto / manual toggle: input {kind:'pilot', side, on}; with the pilot off a side's pieces act only on orders,
     the auto-cards and the King's emergency Wall are off; logged like any human input, so a replay agrees. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
const A = require('../js/ai-rt.js').airt;
const D = BC.data, X = D.RT_V5, U = BC.util;

function mk(o) { return RT.create(Object.assign({ seed: 9, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, o || {})); }
function tick(rs, inputs) { return RT.step(rs, (inputs || []).map((x, k) => Object.assign({ tick: rs.tick + 1, seq: k + 1 }, x))).events; }
function toPlay(rs) { while (rs.phase === 'count') tick(rs); }
function runTo(rs, t, evs, inputsAt) {
  while (!rs.over && rs.t < t) { const e = tick(rs, inputsAt ? inputsAt(rs) : []); if (evs) evs.push(...e); }
  return evs;
}

// the V5 launch values (Version 32) of every tempo knob
const LAUNCH = {
  'READY.P': 1200, 'READY.N': 1600, 'READY.B': 2000, 'READY.R': 2600, 'READY.Q': 2000, 'READY.K': 3000,
  STAGGER_MS: 800, 'DROP.landMs': 600, 'DROP.firstReadyMs': 1000, 'FIGHT.ms': 1200, 'TOKENS.ms': 1000, 'TOKENS.msFast': 800,
  'IDLE.retryMs': 300, 'ORDERS.ttl': 6000, 'ORDERS.blockedMs': 1500, 'ELIXIR.regenMs': 2800, 'ELIXIR.regenFastMs': 1400,
  'KING.graceMs': 5000, 'KING.otGraceMs': 1500, 'URGENCY.stallMs': 12000, 'URGENCY.stallRampMs': 15000, 'EMOTE.gapMs': 14000,
  'BUFF.chargeMs': 6000, 'BUFF.huntMs': 8000, 'BUFF.wallMs': 8000, 'BUFF.bindMs': 3000, 'BUFF.superMs': 10000,
  'AI.rookie.thinkMs': 1800, 'AI.rookie.reactMs': 1800, 'AI.veteran.thinkMs': 1000, 'AI.veteran.reactMs': 1300,
  'AI.warlord.thinkMs': 600, 'AI.warlord.reactMs': 600, STREAK_MS: 4000, 'FX.fightLockPart': 1200
};
function knob(path) { return path.split('.').reduce((o, k) => o[k], X); }

test('pace ×2 slower: every tempo knob is double its V5 launch value; the fight lock is 2400 ms; the leak guard waits ≥ 2× 2500 ms', () => {
  Object.keys(LAUNCH).forEach(k => assert.equal(knob(k), LAUNCH[k] * 2, k));
  assert.equal(X.FIGHT.ms, 2400);
  assert.equal(X.ELIXIR.regenFastMs * 2, X.ELIXIR.regenMs, 'double tempo still regenerates twice as fast');
  assert.ok(X.AUTOCARDS.fullMs >= 5000, 'auto-cards wait at least twice the launch 2500 ms');
  // the fixed rules are untouched: the King's 2 ❤, the 3:00 + 1:00 clock with the last minute at double tempo
  assert.equal(X.CLOCK.ms - X.CLOCK.doubleAt, 60000);
  assert.ok(X.CLOCK.ms >= 180000 && X.CLOCK.ms <= 240000);
  const k = RT.create({ seed: 1 }).s.board.find(p => p && p.cls === 'K');
  assert.equal(k.hp, 2);
});

test('pace ×2 slower: a fresh match really runs at half speed — a pawn bar fills in 2.4 s, one elixir per 5.6 s, one token per 2 s', () => {
  const rs = mk({ autoCards: 'off', ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  toPlay(rs);
  const pawn = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'P');
  assert.equal(RT.durFor(rs, pawn), 2400);
  const e0 = rs.elix.p1;
  rs.tokens.p1 = 0;
  for (let k = 0; k < 20; k++) tick(rs);
  assert.equal(rs.elix.p1 - e0, 2000, '2 s of regen');
  assert.ok(Math.abs(rs.tokens.p1 - 1) < 1e-6, 'one token after 2 s: ' + rs.tokens.p1);
});

test('full armies: drop cards are refused at 16 (armyFull) for the player and never tried by the AI; every deck still cycles a card', () => {
  // the opening hand always holds a cheap card that is not a drop, and cycle() finds a legal non-drop play at a full bar
  Object.keys(D.RT_DECKS).forEach(name => {
    for (let seed = 1; seed <= 6; seed++) {
      const rs = mk({ seed, decks: { p1: D.RT_DECKS[name] } });
      toPlay(rs);
      assert.ok(RT.hand(rs, 'p1').cards.some(id => D.RT_CARDS[id].cost <= 3 && D.RT_CARDS[id].type !== 'drop'), name + ' / ' + seed);
      rs.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs;
      const pk = A.cycle(rs, 'p1');
      assert.ok(pk, 'cycle finds a play: ' + name + ' / ' + seed);
      assert.notEqual(D.RT_CARDS[pk.card].type, 'drop');
      const why = RT.validate(rs, Object.assign({ side: 'p1', kind: 'card' }, pk));
      assert.equal(why, null);
    }
  });
  const rs = mk({ autoCards: 'off' });
  toPlay(rs);
  rs.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs;
  const evs = tick(rs, [{ side: 'p1', kind: 'card', card: 'pawn', sq: 'a3' }]);
  const rej = evs.find(e => e.t === 'rtReject');
  assert.ok(rej && (rej.why === 'armyFull' || rej.why === 'hand'), JSON.stringify(rej));
  // AI v AI: no drop card is played (or refused) while both armies are still whole
  for (const lvl of ['rookie', 'veteran', 'warlord']) {
    const r = mk({ seed: 31, ai: { p1: lvl, p2: lvl }, human: [] }), all = [];
    while (!r.over && RT.armySize(r.s, 'p1') === 16 && RT.armySize(r.s, 'p2') === 16 && r.t < 60000) all.push(...tick(r));
    assert.equal(all.filter(e => e.t === 'rtReject').length, 0, lvl);
    assert.equal(all.filter(e => e.t === 'rtCard' && D.RT_CARDS[e.card].type === 'drop').length, 0, lvl);
  }
});

test('pilot: on by default for both sides; BC.rt.pilot(rs, side); cfg.pilot can start a human side manual, never an AI side', () => {
  const rs = mk();
  assert.deepEqual(rs.pilot, { p1: true, p2: true });
  assert.equal(RT.pilot(rs, 'p1'), true); assert.equal(RT.pilot(rs, 'p2'), true);
  const m = mk({ pilot: { p1: false, p2: false } });
  assert.equal(RT.pilot(m, 'p1'), false);
  assert.equal(RT.pilot(m, 'p2'), true, 'the AI side is always on');
  assert.equal(RT.pilot({}, 'p1'), true, 'an old state without the field is on autopilot');
});

test('pilot: validate + input — a boolean is required, the AI side cannot be switched off, rtPilot is emitted and the input logged', () => {
  const rs = mk();
  assert.equal(RT.validate(rs, { side: 'p1', kind: 'pilot', on: 'no' }), 'pilot');
  assert.equal(RT.validate(rs, { side: 'p3', kind: 'pilot', on: false }), 'side');
  assert.equal(RT.validate(rs, { side: 'p2', kind: 'pilot', on: false }), 'aiPilot');
  assert.equal(RT.validate(rs, { side: 'p2', kind: 'pilot', on: true }), null);
  assert.equal(RT.validate(rs, { side: 'p1', kind: 'pilot', on: false }), null);
  // the countdown takes the switch (the toggle may be flipped before the start)
  assert.equal(rs.phase, 'count');
  let evs = tick(rs, [{ side: 'p1', kind: 'pilot', on: false }]);
  assert.deepEqual(evs.filter(e => e.t === 'rtPilot').map(e => [e.side, e.on]), [['p1', false]]);
  assert.equal(RT.pilot(rs, 'p1'), false);
  assert.equal(rs.log.length, 1); assert.equal(rs.log[0].kind, 'pilot');
  evs = tick(rs, [{ side: 'p2', kind: 'pilot', on: false }]);
  assert.ok(evs.some(e => e.t === 'rtReject' && e.kind === 'pilot' && e.why === 'aiPilot'));
  assert.equal(RT.pilot(rs, 'p2'), true);
  assert.equal(rs.log.length, 1, 'a refused switch is not logged');
});

test('pilot off: the side takes no autonomous action — no move, no attack, no free swing, no threat telegraph, no auto-card, no emergency Wall', () => {
  const rs = mk({ seed: 14, pilot: { p1: false } }), evs = [];
  toPlay(rs);
  runTo(rs, 60000, evs);
  assert.equal(evs.filter(e => e.t === 'rtMove' && e.side === 'p1').length, 0, 'no p1 move');
  assert.equal(evs.filter(e => e.t === 'rtFight' && e.side === 'p1').length, 0, 'no p1 attack');
  assert.equal(evs.filter(e => e.t === 'rtCard' && e.side === 'p1').length, 0, 'no auto-card');
  assert.equal(evs.filter(e => e.t === 'rtThreat' && e.on && /^p1-/.test(e.attId)).length, 0, 'no telegraph from a manual side');
  assert.equal(rs.stats.p1.autoCards, 0);
  assert.ok(evs.some(e => e.t === 'rtMove' && e.side === 'p2') || evs.some(e => e.t === 'rtFight' && e.side === 'p2'), 'the AI side still plays');
  // the emergency Wall is off too: a 1-❤ King under attack with Wall in hand and a full bar gets no help
  const r2 = mk({ seed: 3, pilot: { p1: false }, decks: { p1: ['wall', 'charge', 'hunt', 'volley', 'pawn', 'knight', 'rook', 'fireball'] } });
  toPlay(r2);
  const k = r2.s.board.find(p => p && p.side === 'p1' && p.cls === 'K'); k.hp = 1;
  r2.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs;
  const e2 = runTo(r2, 15000, []);
  assert.equal(e2.filter(e => e.t === 'rtCard' && e.side === 'p1').length, 0);
});

test('pilot off: orders still work — an ordered piece moves when ready, the others stay put; hand-played cards still go', () => {
  const rs = mk({ seed: 15, pilot: { p1: false }, autoCards: 'off' });
  toPlay(rs);
  const s = rs.s, pawn = s.board.find(p => p && p.side === 'p1' && p.cls === 'P' && p.id === 'p1-e2') || s.board.find(p => p && p.side === 'p1' && p.cls === 'P');
  const pi = s.board.indexOf(pawn), to = U.idxToSq(pi + s.size, s.size);
  rs.bars[pawn.id].readyAt = 0;
  const evs = tick(rs, [{ side: 'p1', kind: 'order', id: pawn.id, to }]);
  runTo(rs, 6000, evs);
  const moves = evs.filter(e => e.t === 'rtMove' && e.side === 'p1');
  assert.ok(moves.length >= 1 && moves.every(e => e.id === pawn.id), JSON.stringify(moves));
  assert.ok(evs.some(e => e.t === 'rtOrder' && e.id === pawn.id && e.state === 'done'));
  // a goto keeps stepping until it arrives (orders are the only way a manual piece acts)
  const kn = rs.s.board.find(p => p && p.side === 'p1' && p.cls === 'N');
  const ev2 = tick(rs, [{ side: 'p1', kind: 'order', id: kn.id, to: 'd5' }]);
  runTo(rs, rs.t + 14000, ev2);
  assert.ok(ev2.filter(e => e.t === 'rtMove' && e.id === kn.id).length >= 1, 'the knight stepped');
  // a card by hand
  rs.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs;
  const id = RT.hand(rs, 'p1').cards.find(c => !RT.cardTargets(rs, 'p1', c).reason);
  const tg = RT.cardTargets(rs, 'p1', id), inp = { side: 'p1', kind: 'card', card: id };
  if (tg.kind === 'squares') inp.sq = tg.list[0];
  if (tg.kind === 'pieces') inp.targetId = tg.list[0];
  assert.ok(tick(rs, [inp]).some(e => e.t === 'rtCard' && e.side === 'p1' && e.card === id));
});

test('pilot back on: the pieces act on their own again', () => {
  const rs = mk({ seed: 16, pilot: { p1: false } });
  toPlay(rs);
  runTo(rs, 10000);
  const evs = tick(rs, [{ side: 'p1', kind: 'pilot', on: true }]);
  assert.ok(evs.some(e => e.t === 'rtPilot' && e.side === 'p1' && e.on === true));
  runTo(rs, 30000, evs);
  assert.ok(evs.some(e => (e.t === 'rtMove' || e.t === 'rtFight') && e.side === 'p1'), 'p1 moves again');
});

test('replay: a pilot toggle mid-match (off at 20 s, on at 45 s) replays to the same hash from seed + human log', () => {
  const cfg = { seed: 46, ai: { p1: null, p2: 'veteran' }, human: ['p1'] };
  const pol = (rs, side) => {
    const out = A.policies.realistic(rs, side);
    if (rs.t === 20000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 45000) out.push({ kind: 'pilot', on: true });
    return out;
  };
  const a = RT.run(cfg, { p1: pol }, null, { noEvents: true });
  const b = RT.run(cfg, { p1: pol }, null, { noEvents: true });
  assert.equal(RT.hash(a.rs), RT.hash(b.rs));
  assert.equal(a.rs.log.filter(x => x.kind === 'pilot').length, 2);
  const rs = RT.create(cfg), byTick = {};
  a.rs.log.forEach(x => { (byTick[x.tick] = byTick[x.tick] || []).push(x); });
  while (!rs.over && rs.t < X.CLOCK.ms + X.CLOCK.otMs + 1000) RT.step(rs, (byTick[rs.tick + 1] || []).map(x => Object.assign({}, x)));
  assert.equal(RT.hash(rs), RT.hash(a.rs), 'replay = seed + human log');
  // the toggle changes the match (the hash covers rs.pilot and everything it changed)
  const c = RT.run(cfg, { p1: 'realistic' }, null, { noEvents: true });
  assert.notEqual(RT.hash(c.rs), RT.hash(a.rs));
});
