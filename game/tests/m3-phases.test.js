/* V3 "Brawl" — phases and clock stamping, minute grants, elixir, skill recharge, time-up score, determinism
 * (docs/V3-mechanics.md §1, §4, §6, §14.2, 14.3, 14.9, 14.10) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { BC, E, CM, mk, at, phase, quietMove, K1, K2 } = require('./m3-helpers.js');
const AI = BC.ai;

// a crowded middle: every event kind finds a footprint with both sides in it
const MID = {
  p1: [K1, { sq: 'c4', cls: 'P' }, { sq: 'd4', cls: 'P' }, { sq: 'e4', cls: 'P' }, { sq: 'f4', cls: 'P' }, { sq: 'c3', cls: 'N' }, { sq: 'f3', cls: 'N' }, { sq: 'd3', cls: 'B' }],
  p2: [K2, { sq: 'c5', cls: 'P' }, { sq: 'd5', cls: 'P' }, { sq: 'e5', cls: 'P' }, { sq: 'f5', cls: 'P' }, { sq: 'c6', cls: 'N' }, { sq: 'f6', cls: 'N' }, { sq: 'e6', cls: 'B' }]
};
function burn(s, n, stamp) {
  const evs = [];
  for (let k = 0; k < n && !s.over; k++) {
    const a = Object.assign({}, quietMove(s));
    if (stamp) a.t = stamp(s);
    const r = E.apply(s, a);
    evs.push.apply(evs, r.events);
    s = r.state;
  }
  return { s, evs };
}

test('m3 §14.2: ply-driven phases — brawl at 14, recruit at 21, mayhem at 28, event slots every 7', function () {
  let s = mk(MID, { clock: null });
  let r = burn(s, 13); s = r.s;
  assert.strictEqual(s.m3.phase, 'chess');
  r = burn(s, 1); s = r.s;
  assert.strictEqual(s.ply, 14); assert.strictEqual(s.m3.phase, 'brawl'); assert.strictEqual(s.m3.recruitOn, false);
  assert.ok(r.evs.some(function (e) { return e.t === 'm3phase' && e.phase === 'brawl'; }));
  r = burn(s, 6); s = r.s; assert.strictEqual(s.m3.recruitOn, false);
  r = burn(s, 1); s = r.s; assert.strictEqual(s.ply, 21); assert.strictEqual(s.m3.recruitOn, true);
  assert.ok(r.evs.some(function (e) { return e.t === 'm3phase' && e.phase === 'recruit'; }));
  r = burn(s, 7); s = r.s;
  assert.strictEqual(s.ply, 28); assert.strictEqual(s.m3.phase, 'mayhem');
  assert.strictEqual(s.m3.fired[0].slot, 0); assert.strictEqual(s.m3.fired[0].kind, 'rain', 'slot 0 is always the Downpour');
  assert.ok(s.m3.pending && s.m3.pending.landsAt === 30);
  r = burn(s, 7); s = r.s;
  assert.strictEqual(s.m3.fired[1].slot, 1); assert.strictEqual(s.m3.fired[1].kind, 'quake'); assert.strictEqual(s.m3.fired[1].ply, 35);
  r = burn(s, 7); s = r.s;
  assert.strictEqual(s.m3.fired[2].slot, 2); assert.strictEqual(s.m3.fired[2].ply, 42); assert.notStrictEqual(s.m3.fired[2].kind, 'quake');
});

test('m3 §14.2: a.t drives the clock — brawl at 60000 even at ply 3; untimed matches ignore a.t', function () {
  let s = mk(MID);
  const ts = [1000, 2000, 60000];
  let r = burn(s, 3, function (x) { return ts[x.ply]; }); s = r.s;
  assert.strictEqual(s.ply, 3); assert.strictEqual(s.m3.t, 60000); assert.strictEqual(s.m3.phase, 'brawl');
  assert.strictEqual(s.players.p1.m3.gold, 2); assert.strictEqual(s.players.p1.m3.spell, 1);
  // t never goes back
  r = burn(s, 1, function () { return 5000; }); assert.strictEqual(r.s.m3.t, 60000);
  const u = burn(mk(MID, { clock: null }), 3, function (x) { return ts[x.ply]; }).s;
  assert.strictEqual(u.m3.phase, 'chess');
});

test('m3 §14.2: AI search and hypothetical applies leave s.m3.t alone', function () {
  let s = burn(mk(MID), 2, function (x) { return 20000 + x.ply * 1000; }).s;
  const t0 = s.m3.t;
  const plan = AI.plan(s, 'veteran', null, { deterministic: true });
  assert.strictEqual(plan.action.t, undefined);
  assert.strictEqual(s.m3.t, t0);
  const r = E.apply(s, plan.action);
  assert.strictEqual(r.state.m3.t, t0);
});

test('m3 §14.2: two overdue slots — only the later one fires, the earlier one is marked skipped', function () {
  let s = mk(MID);
  const ts = [120000, 121000, 122000, 185000];
  const r = burn(s, 4, function (x) { return ts[x.ply]; }); s = r.s;
  assert.strictEqual(s.m3.phase, 'mayhem');
  const f = s.m3.fired;
  assert.strictEqual(f[0].slot, 0);
  assert.deepStrictEqual({ slot: f[1].slot, skipped: f[1].skipped }, { slot: 1, skipped: 'late' });
  assert.strictEqual(f[2].slot, 2); assert.notStrictEqual(f[2].skipped, 'late', 'the later slot is drawn (it may still find no tiles)');
  assert.ok(f[2].kind, 'slot 2 drew a kind');
  assert.strictEqual(s.m3.slot, 3);
  if (!f[2].skipped) assert.ok(s.m3.pending && s.m3.pending.slot === 2);
  // phase changes / charges / the war chest are never skipped: 3 minute marks happened (1:00, 2:00, 3:00)
  assert.strictEqual(s.m3.minute, 3); assert.strictEqual(s.players.p1.m3.gold, 6); assert.strictEqual(s.players.p2.m3.gold, 6);
});

test('m3 §4, §7: war chest +2 at each minute mark (8 in total), spell charges bank at most 1', function () {
  let s = mk(MID, { clock: null });
  let r = burn(s, 14); s = r.s;
  assert.strictEqual(s.players.p1.m3.spell, 1); assert.strictEqual(s.players.p2.m3.gold, 2);
  r = burn(s, 14); s = r.s;
  assert.strictEqual(s.players.p1.m3.spell, 1, 'a charge that arrives while one is held is lost');
  assert.ok(r.evs.some(function (e) { return e.t === 'm3charge' && e.lost; }));
  r = burn(s, 28); s = r.s;
  assert.strictEqual(s.players.p1.m3.gold, 8); assert.strictEqual(s.players.p2.m3.gold, 8);
  r = burn(s, 14); s = r.s;
  assert.strictEqual(s.players.p1.m3.gold, 8, 'the chest pays only at 1:00 … 4:00');
});

test('m3 §14.9: elixir — first mover 0, second 1; +1 every second own turn; +1 per non-pawn loss', function () {
  let s = mk(MID, { clock: null });
  assert.deepStrictEqual([s.players.p1.elixir, s.players.p2.elixir], [0, 1]);
  const f2 = mk(MID, { clock: null, first: 'p2' });
  assert.strictEqual(f2.turn, 'p2'); assert.deepStrictEqual([f2.players.p2.elixir, f2.players.p1.elixir], [0, 1]);
  s = burn(s, 1).s; assert.strictEqual(s.players.p2.elixir, 1);
  s = burn(s, 1).s; assert.strictEqual(s.players.p1.elixir, 1);            // p1's 2nd turn
  s = burn(s, 1).s; assert.strictEqual(s.players.p2.elixir, 2);            // p2's 2nd turn
  s = burn(s, 2).s; assert.deepStrictEqual([s.players.p1.elixir, s.players.p2.elixir], [1, 2]);
  s = burn(s, 2).s; assert.deepStrictEqual([s.players.p1.elixir, s.players.p2.elixir], [2, 3]);
  // losses: a knight +1, a pawn 0
  const k = mk({ p1: [K1, { sq: 'd4', cls: 'N' }, { sq: 'b4', cls: 'P' }], p2: [K2, { sq: 'e6', cls: 'N' }, { sq: 'c5', cls: 'P' }] });
  let r = E.apply(k, { type: 'attack', from: 'd4', to: 'e6', faces: [20, 1] });
  assert.strictEqual(r.state.players.p2.elixir, 2);
  r = E.apply(r.state, { type: 'attack', from: 'c5', to: 'b4', faces: [20, 1] });
  assert.strictEqual(r.state.players.p1.elixir, 0 + 1, 'p1: +1 from its 2nd turn only (the pawn loss pays nothing)');
});

test('m3 §14.10: class skills recharge at every phase start (3 uses per side per match)', function () {
  let s = mk({ p1: [K1, { sq: 'd2', cls: 'R' }, { sq: 'b1', cls: 'N' }], p2: [K2, { sq: 'd7', cls: 'P' }, { sq: 'a7', cls: 'P' }, { sq: 'h6', cls: 'N' }] }, { clock: null });
  s = E.apply(s, { type: 'attack', from: 'd2', to: 'd7', skill2: 'ram', faces: [1, 20] }).state;
  assert.strictEqual(s.players.p1.m3.skills.R, false);
  assert.ok(!E.legalActions(s, { skills2: true }).some(function (a) { return a.skill2 === 'ram'; }) || s.turn === 'p2');
  s = burn(s, 13).s;
  assert.strictEqual(s.ply, 14); assert.strictEqual(s.players.p1.m3.skills.R, true);
});

test('m3 §4: time-up score = material on the board (reserves count) + bounty; the Duel breaks a tie', function () {
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'f6', cls: 'N' }, { sq: 'g6', cls: 'N' }] });
  s.players.p2.m3.bounty = 1;
  s.players.p1.m3.gold = 20;                                       // unspent gold scores 0
  let r = E.apply(s, { type: 'timeUp' });
  assert.deepStrictEqual(r.state.over.score.p1, { material: 6, bounty: 0, duel: 0, total: 6 });
  assert.deepStrictEqual(r.state.over.score.p2, { material: 6, bounty: 1, duel: 0, total: 7 });
  assert.strictEqual(r.state.over.winner, 'p2'); assert.strictEqual(r.state.over.duel, null);
  s.players.p2.m3.bounty = 0;
  r = E.apply(s, { type: 'timeUp', duel: [20, 1] });
  assert.strictEqual(r.state.over.winner, 'p1'); assert.ok(r.state.over.duel && r.state.over.duel.winner === 'p1');
  assert.ok(r.events.some(function (e) { return e.t === 'duel' && e.m3; }));
});

test('m3 §14.3: determinism — the same seed and actions (with t) give an identical state (vs AI and hotseat replay)', function () {
  function play(mode, pick) {
    let s = mk(null, { seed: 4242, mode, ai: { p1: null, p2: mode === 'ai' ? 'rookie' : null } });
    const log = [];
    for (let k = 0; k < 64 && !s.over; k++) {
      const a = Object.assign({}, pick(s, k), { t: 2500 * (k + 1) });
      log.push(a);
      s = E.apply(s, a).state;
    }
    return { s, log };
  }
  const rnd = BC.rng.mulberry32(99);
  [['ai', function (s) { return AI.choose(s, 'rookie', null, { deterministic: true }); }],
   ['hotseat', function (s) { const acts = E.legalActions(s, { supers: true, skills2: true }); return acts[Math.floor(rnd() * acts.length)]; }]].forEach(function (m) {
    const a = play(m[0], m[1]);
    let b = mk(null, { seed: 4242, mode: m[0], ai: { p1: null, p2: m[0] === 'ai' ? 'rookie' : null } });
    a.log.forEach(function (x) { b = E.apply(b, x).state; });
    assert.strictEqual(JSON.stringify(b), JSON.stringify(a.s), m[0]);
    assert.ok(a.s.m3.phase !== 'chess', m[0] + ' reached the brawl');
  });
});
