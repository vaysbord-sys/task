/* ai.test.js — BUILD_SPEC §12.1: legal actions on 200 random positions (all levels), Warlord ≤ 250 ms with an injected
 * clock on the 8×8 midgame fixture, Warlord takes the 70% shot at a 1♥ cracked King, Veteran does not trade a pawn for
 * a scratch on a 3♥ Rook, Rookie never plays the Commander; plus the no-hidden-information and budget contracts. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const BC = require('./load.js');
const E = BC.engine, A = BC.ai, D = BC.data;

const realClock = () => performance.now();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** V3: AI attacks also carry {special, power}; power is a MOD flag the engine trusts, special must be a legal variant */
function isLegal(s, a) {
  const b = Object.assign({}, a); delete b.power;
  if (b.special === false) delete b.special;
  return E.legalActions(s, { specials: true }).some(x => same(x, b));
}

/** random positions across boards, tiers and modes (seeded) */
function randomPositions(n) {
  const rnd = BC.rng.mulberry32(0xA1);
  const out = [];
  const cfgs = [
    // V3 §2.9: 8×8 only — the former 6×6 cases became the V3 / basic / quick tiers on sekigahara8 (same case count)
    { board: 'sekigahara8', tier: 3 }, { board: 'sekigahara8', tier: 2 }, { board: 'sekigahara8', tier: 'v3', clock: { ms: 300000 } },
    { board: 'sekigahara8', tier: 'quick' }, { board: 'sekigahara8', tier: 'basic' }, { board: 'sekigahara8', tier: 1 }
  ];
  let k = 0;
  while (out.length < n) {
    const c = cfgs[k % cfgs.length];
    const armies = k % 2 ? { p1: 'maurya', p2: 'tokugawa' } : { p1: 'tokugawa', p2: 'maurya' };
    let s = E.newMatch(Object.assign({ seed: 1000 + k, armies }, c));
    const plies = Math.floor(rnd() * 40);
    for (let i = 0; i < plies && !s.over; i++) {
      const acts = E.legalActions(s);
      s = E.apply(s, acts[Math.floor(rnd() * acts.length)]).state;
    }
    if (!s.over) out.push(s);
    k++;
  }
  return out;
}

function midgame8() {
  let s = E.newMatch({ board: 'sekigahara8', tier: 3, seed: 11 });
  const rnd = BC.rng.mulberry32(2);
  for (let k = 0; k < 24 && !s.over; k++) { const a = E.legalActions(s); s = E.apply(s, a[Math.floor(rnd() * a.length)]).state; }
  assert.equal(s.over, null);
  return s;
}

test('ai: every level returns a legal action on 200 random positions', () => {
  const pos = randomPositions(200);
  for (const s of pos) {
    for (const level of ['rookie', 'veteran', 'warlord']) {
      const a = A.choose(s, level, null, {});
      assert.ok(isLegal(s, a), level + ' ' + JSON.stringify(a) + ' at ply ' + s.ply + ' ' + s.cfg.board);
      assert.equal(a.face, undefined, 'never forces a die');
      E.apply(s, a);   // throws if illegal
    }
  }
});

test('ai: a skirmish with stratagems and a hero is played legally to the end by the Veteran', () => {
  const setup = {
    p1: [{ sq: 'c1', cls: 'K', crewUid: 'hero', lvl: 3, skills: ['niten'] }, { sq: 'a2', cls: 'P' }, { sq: 'b2', cls: 'P', lvl: 2, skills: ['sutemi'] },
      { sq: 'd2', cls: 'P' }, { sq: 'e1', cls: 'B', lvl: 2 }],
    p2: [{ sq: 'e8', cls: 'R', leader: true, lvl: 2 }, { sq: 'c7', cls: 'P' }, { sq: 'd7', cls: 'P' }, { sq: 'f7', cls: 'P' }, { sq: 'g8', cls: 'N' }]
  };
  let s = E.newMatch({ board: 'skirmish8', tier: 1, mode: 'skirmish', armies: { p1: 'tokugawa', p2: 'maurya' }, seed: 5, setup,
    skirmish: { initiator: 'p1', cap: 12, levels: true, terrain: { forest: ['c3'], palisade: [], water: ['f3'], ford: [] },
      stratagems: ['ibukiFog', 'peach', 'kunitomoVolley'] } });
  let n = 0;
  while (!s.over && n++ < 200) {
    const a = A.choose(s, 'veteran', null, {});
    assert.ok(isLegal(s, a), JSON.stringify(a));
    s = E.apply(s, a).state;
  }
  assert.ok(s.over, 'the skirmish ends');
});

test('ai: Warlord decides within 250 ms (injected clock) on the 8×8 midgame fixture', () => {
  const s = midgame8();
  A.choose(s, 'warlord', realClock);           // warm-up (JIT)
  let worst = 0;
  for (let k = 0; k < 5; k++) {
    const t0 = realClock();
    const r = A.plan(s, 'warlord', realClock);
    const dt = realClock() - t0;
    worst = Math.max(worst, dt);
    assert.ok(isLegal(s, r.action));
    assert.ok(r.ms <= 250, 'self-reported ' + r.ms);
  }
  assert.ok(worst <= 250, 'Warlord took ' + worst.toFixed(1) + ' ms');
});

test('ai: the budget is honoured with a slow clock (falls back to a completed ranking)', () => {
  const s = midgame8();
  let t = 0;
  const slow = () => (t += 9);                 // every clock read costs 9 "ms"
  const r = A.plan(s, 'warlord', slow);
  assert.ok(r.timedOut, 'the search noticed the budget');
  assert.ok(isLegal(s, r.action));
  assert.ok(r.ms <= 250, 'stopped at ' + r.ms + ' ms of injected time');
});

test('ai: Warlord takes a 70% shot at a 1♥ cracked King over a defensive move', () => {
  // P1 (to move): King a1 at 1♥ under fire from the enemy Queen on c3; P1's Queen on d4 can strike the cracked King on e5.
  const s = E.newMatch({ board: 'sekigahara8', tier: 1, seed: 3, setup: {
    p1: [{ sq: 'a1', cls: 'K', hp: 1, armour: false, moved: true }, { sq: 'd4', cls: 'Q' }, { sq: 'h2', cls: 'P' }],
    p2: [{ sq: 'e5', cls: 'K', hp: 1, armour: false, moved: true }, { sq: 'c3', cls: 'Q' }, { sq: 'h7', cls: 'P' }]
  } });
  const o = E.odds(s, 'd4', 'e5');
  assert.equal(o.hit, 0.7);
  assert.ok(E.legalActions(s).some(a => a.type === 'move' && a.from === 'a1'), 'a defensive King move exists');
  const a = A.choose(s, 'warlord', realClock);
  assert.equal(a.type, 'attack');
  assert.equal(a.from, 'd4'); assert.equal(a.to, 'e5');
});

test('ai: Veteran does not attack a 3♥ Rook with a pawn at 65% when the pawn is then hit back at 80%', () => {
  // P1 pawn d4 may hit the Rook on e5 (65%, kill 5%) and stay where the enemy Queen (b6) hits it at 80%,
  // or step to d5, out of reach (the Rook is stunned this turn by a Lotus Bash). The c3 pawn cancels the Rook's Support.
  let s = E.newMatch({ board: 'sekigahara8', tier: 3, seed: 4, armies: { p1: 'maurya', p2: 'tokugawa' }, setup: {
    p1: [{ sq: 'a1', cls: 'K', moved: true }, { sq: 'd4', cls: 'P', moved: true }, { sq: 'c3', cls: 'P', moved: true }, { sq: 'h2', cls: 'P' }],
    p2: [{ sq: 'h8', cls: 'K', moved: true }, { sq: 'e5', cls: 'R', moved: true }, { sq: 'b6', cls: 'Q' }, { sq: 'a7', cls: 'P' }]
  } });
  s = E.setHand(s, 'p1', [], 0);
  s.board[E._.I(s, 'e5')].status.stun = true;
  const atk = E.odds(s, 'd4', 'e5');
  assert.equal(atk.hit, 0.65); assert.equal(atk.kill, 0.05);
  assert.equal(E.odds(s, 'b6', 'd4').hit, 0.8);
  for (let seed = 0; seed < 6; seed++) {        // the 15% noise never picks the bad trade either
    const t = E.clone(s); t.cfg = Object.assign({}, t.cfg, { seed: 40 + seed });
    const a = A.choose(t, 'veteran', null, {});
    assert.ok(!(a.type === 'attack' && a.from === 'd4' && a.to === 'e5'), JSON.stringify(a));
  }
});

test('ai: Rookie never plays the Commander (Tier 3, Commander affordable)', () => {
  let seen = 0;
  for (let g = 0; g < 30; g++) {
    let s = E.newMatch({ board: 'sekigahara8', tier: 3, seed: g % 2 ? 900 + g : 300 + g, armies: g % 4 < 2 ? undefined : { p1: 'maurya', p2: 'tokugawa' } });
    for (let n = 0; n < 60 && !s.over; n++) {
      const P = s.players[s.turn];
      if (!P.cpUsed && P.spirit < 5 && n % 3 === 0) { s = E.clone(s); s.players[s.turn].spirit = 6; }
      const canCp = E.legalActions(s).some(a => a.type === 'commander');
      if (canCp) seen++;
      const a = A.choose(s, 'rookie', null, {});
      assert.notEqual(a.type, 'commander');
      s = E.apply(s, a).state;
    }
  }
  assert.ok(seen > 20, 'the Commander was available ' + seen + ' times');
});

test('ai: Rookie never attacks below a 45% headline except a King', () => {
  for (const s of randomPositions(60)) {
    const a = A.choose(s, 'rookie', null, {});
    if (a.type !== 'attack') continue;
    const def = s.board[E._.I(s, a.to)];
    if (def.cls === 'K') continue;
    const o = E.odds(s, a.from, a.to, { strike: a.strike, fate: a.fate });
    const head = o.kill > 0 ? o.kill : o.hit;
    assert.ok(head >= 0.45 || !E.legalActions(s).some(x => x.type === 'move' || x.type === 'rest'), JSON.stringify(a) + ' ' + head);
  }
});

test('ai: training wheels — the Rookie plays no card while its opponent trails by ≥ 4 WP', () => {
  for (let g = 0; g < 40; g++) {
    let s = E.newMatch({ board: 'sekigahara8', tier: 2, seed: 900 + g });
    s = E.clone(s); s.players.p1.wp = 5; s.players.p2.wp = 0; s.players.p1.spirit = 6;
    const a = A.choose(s, 'rookie', null, { trainingWheels: true });
    assert.notEqual(a.type, 'card');
    assert.equal(a.strike, undefined);
  }
});

test('ai: chance children never read the dice stream (bands from odds, probabilities sum to 1)', () => {
  const s = midgame8();
  const atks = E.legalActions(s).filter(a => a.type === 'attack').slice(0, 8);
  assert.ok(atks.length > 0);
  for (const a of atks) {
    const ch = A.outcomes(s, a);
    const o = E.odds(s, a.from, a.to, { strike: a.strike, fate: a.fate });
    const tot = ch.reduce((x, c) => x + c.p, 0);
    assert.ok(Math.abs(tot - 1) < 1e-9);
    ch.forEach(c => assert.equal(c.p, o.p[c.band]));
    // two seeds = two different real dice, same children
    const t = E.clone(s); t.cfg = Object.assign({}, t.cfg, { seed: s.cfg.seed + 1 });
    const ch2 = A.outcomes(t, a);
    assert.deepEqual(ch.map(c => c.band), ch2.map(c => c.band));
  }
  // a dice card (Teppō Volley) splits into success / failure with p = (10 + pawns)/20
  let s2 = E.newMatch({ board: 'sekigahara8', tier: 2, seed: 1, setup: {
    p1: [{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }, { sq: 'f4', cls: 'P' }], p2: [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'N' }] } });
  s2 = E.setHand(s2, 'p1', ['teppoVolley'], 3);
  const ch = A.outcomes(s2, { type: 'card', id: 'teppoVolley', targets: ['e5'] });
  assert.equal(ch.length, 2);
  assert.ok(Math.abs(ch[0].p - 0.6) < 1e-9);
});

test('ai: evaluate is antisymmetric and deterministic; decisions are reproducible', () => {
  for (const s of randomPositions(20)) {
    assert.ok(Math.abs(A.evaluate(s, 'p1') + A.evaluate(s, 'p2')) < 1e-9);
    assert.deepEqual(A.choose(s, 'veteran'), A.choose(s, 'veteran'));
    assert.deepEqual(A.choose(s, 'warlord'), A.choose(s, 'warlord'));
  }
});

test('ai: level names per army', () => {
  assert.equal(A.levelName('warlord', 'tokugawa'), 'Shogun');
  assert.equal(A.levelName('warlord', 'maurya'), 'Samrāṭ');
  assert.equal(A.levelName('rookie', 'maurya'), 'Padāti');
  assert.equal(D.ARMIES.tokugawa.kingTitle, 'Shogun');
});

test('ai V3: AI-vs-AI v3 matches stay legal to the end (specials, PERFECT, late clock); attacks carry boolean flags', () => {
  let specials = 0, powers = 0, attacks = 0;
  for (let g = 0; g < 4; g++) {
    let s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 4400 + g, clock: { ms: D.MATCH_MS }, armies: g % 2 ? { p1: 'maurya', p2: 'tokugawa' } : undefined });
    let n = 0, left = D.MATCH_MS;
    while (!s.over && n++ < 400) {
      left = Math.max(0, left - 2500);                         // a fake clock: ~2.5 s a ply
      if (left === 0) { s = E.apply(s, { type: 'timeUp' }).state; break; }
      const a = A.choose(s, ['rookie', 'veteran'][n % 2], null, { timeLeftMs: left, nodes: 3000 });
      assert.ok(isLegal(s, a), JSON.stringify(a));
      if (a.type === 'attack') {
        attacks++; assert.equal(typeof a.special, 'boolean'); assert.equal(typeof a.power, 'boolean');
        if (a.special) specials++; if (a.power) powers++;
      }
      s = E.apply(s, a).state;
    }
    assert.ok(s.over, 'the match ends');
    assert.ok(['regicide', 'time'].includes(s.over.reason), s.over.reason);
  }
  assert.ok(attacks > 10 && specials > 0 && powers > 0, attacks + ' attacks, ' + specials + ' specials, ' + powers + ' PERFECTs');
});

test('ai V3: onlyCls keeps the lesson AI on its King; legacy tiers get no special / power fields', () => {
  const s = E.newMatch(D.lessonCfg('win', 'tokugawa'));
  const t = E.apply(s, { type: 'move', from: 'h2', to: 'h3' }).state;
  for (const lv of ['rookie', 'veteran', 'warlord']) {
    const a = A.choose(t, lv, null, { onlyCls: ['K'] });
    assert.equal(t.board[BC.util.sqToIdx(a.from, 8)].cls, 'K', lv);
  }
  const b = E.newMatch({ board: 'sekigahara8', tier: 'quick', seed: 2 });
  const a = A.choose(b, 'veteran', null, {});
  assert.ok(!('special' in a) && !('power' in a));
});
