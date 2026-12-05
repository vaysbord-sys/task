/* V3 "Brawl" — phases and clock stamping, minute grants, elixir, skill recharge, time-up score, determinism
 * (docs/V3-mechanics.md §1, §4, §6, §14.2, 14.3, 14.9, 14.10) */
'use strict';
const test0 = require('node:test');
// round 5 switched natural events and spells off by data flag (COMBAT_M3.WX.off / SPELL.off); each test here turns them
// back on so their dormant code stays covered, and restores the shipped defaults after
const test = function (name, fn) {
  return test0(name, function (t) {
    const C = CM, done = function () { C.WX.off = true; C.SPELL.off = false; };
    C.WX.off = false; C.SPELL.off = false;
    let r; try { r = fn(t); } catch (e) { done(); throw e; }
    if (r && typeof r.then === 'function') return r.then(function (v) { done(); return v; }, function (e) { done(); throw e; });
    done(); return r;
  });
};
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

test('m3 §14.2 (round 4): ply-driven phases of the 4:00 match — brawl at 20, recruit at 29, mayhem at 39, an event every 18.2 s', function () {
  const SC = E.m3.schedFor(null);
  assert.deepStrictEqual(SC.ms, { total: 240000, brawl: 30000, recruit: 44000, mayhem: 58000, slot: 18200, tick: 42000 });
  assert.deepStrictEqual([SC.ply.brawl, SC.ply.recruit, SC.ply.mayhem, SC.ply.end], [20, 29, 39, 160]);
  let s = mk(MID, { clock: null });
  let r = burn(s, 19); s = r.s;
  assert.strictEqual(s.m3.phase, 'chess');
  r = burn(s, 1); s = r.s;
  assert.strictEqual(s.ply, 20); assert.strictEqual(s.m3.phase, 'brawl'); assert.strictEqual(s.m3.recruitOn, false);
  assert.ok(r.evs.some(function (e) { return e.t === 'm3phase' && e.phase === 'brawl'; }));
  r = burn(s, 8); s = r.s; assert.strictEqual(s.m3.recruitOn, false);
  r = burn(s, 1); s = r.s; assert.strictEqual(s.ply, 29); assert.strictEqual(s.m3.recruitOn, true);
  assert.ok(r.evs.some(function (e) { return e.t === 'm3phase' && e.phase === 'recruit'; }));
  r = burn(s, 10); s = r.s;
  assert.strictEqual(s.ply, 39); assert.strictEqual(s.m3.phase, 'mayhem');
  assert.strictEqual(s.m3.fired[0].slot, 0); assert.ok(CM.WX.deck.indexOf(s.m3.fired[0].kind) >= 0, 'slot 0 draws from the weather deck');
  assert.ok(s.m3.pending && s.m3.pending.landsAt === 41, 'the telegraph still gives each side one move');
  r = burn(s, 12); s = r.s;
  assert.strictEqual(s.m3.fired[1].slot, 1); assert.strictEqual(s.m3.fired[1].ply, 51, '1:16');
  assert.notStrictEqual(s.m3.fired[1].kind, s.m3.fired[0].kind, 'never the same kind twice in a row');
  r = burn(s, 12); s = r.s;
  assert.strictEqual(s.m3.fired[2].slot, 2); assert.strictEqual(s.m3.fired[2].ply, 63, '1:34');
});

test('m3 round 3: a 5:00 clock keeps the 0:30 opening and stretches the rest ×1.8; the ply column scales with it', function () {
  const SC = E.m3.schedFor(300000);
  assert.deepStrictEqual(SC.ms, { total: 300000, brawl: 30000, recruit: 48000, mayhem: 66000, slot: 23400, tick: 54000 });
  assert.deepStrictEqual([SC.ply.brawl, SC.ply.recruit, SC.ply.mayhem, SC.ply.end], [20, 32, 44, 200]);
  assert.deepStrictEqual([0, 1, 2, 3].map(SC.slotMs), [66000, 89400, 112800, 136200]);
  assert.deepStrictEqual([1, 2, 3, 4].map(SC.tickMs), [30000, 66000, 120000, 174000]);
  let s = mk(MID, { clock: { ms: 300000 } });
  assert.strictEqual(E.m3.sched(s).T, 300000);
  s = burn(s, 2, function (x) { return [47000, 48000][x.ply]; }).s;
  assert.strictEqual(s.m3.phase, 'brawl'); assert.strictEqual(s.m3.recruitOn, true);
  s = burn(s, 1, function () { return 66000; }).s;
  assert.strictEqual(s.m3.phase, 'mayhem'); assert.ok(CM.WX.deck.indexOf(s.m3.fired[0].kind) >= 0);
});

test('m3 §14.2: a.t drives the clock — brawl at 30000 (0:30) even at ply 3; untimed matches ignore a.t', function () {
  let s = mk(MID);
  const ts = [1000, 2000, 30000];
  let r = burn(s, 3, function (x) { return ts[x.ply]; }); s = r.s;
  assert.strictEqual(s.ply, 3); assert.strictEqual(s.m3.t, 30000); assert.strictEqual(s.m3.phase, 'brawl');
  assert.strictEqual(s.players.p1.m3.gold, 0, 'round 5: no war chest'); assert.strictEqual(s.players.p1.m3.spell, 1);
  // t never goes back
  r = burn(s, 1, function () { return 5000; }); assert.strictEqual(r.s.m3.t, 30000);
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
  const ts = [58000, 59000, 60000, 101000];          // round 4 (4:00): slots at 0:58, 1:16.2, 1:34.4; grants 0:30, 0:58, 1:40
  const r = burn(s, 4, function (x) { return ts[x.ply]; }); s = r.s;
  assert.strictEqual(s.m3.phase, 'mayhem');
  const f = s.m3.fired;
  assert.strictEqual(f[0].slot, 0);
  assert.deepStrictEqual({ slot: f[1].slot, skipped: f[1].skipped }, { slot: 1, skipped: 'late' });
  assert.strictEqual(f[2].slot, 2); assert.notStrictEqual(f[2].skipped, 'late', 'the later slot is drawn (it may still find no tiles)');
  assert.ok(f[2].kind, 'slot 2 drew a kind');
  assert.strictEqual(s.m3.slot, 3);
  if (!f[2].skipped) assert.ok(s.m3.pending && s.m3.pending.slot === 2);
  // phase changes / charges / the war chest are never skipped: 3 grant ticks happened (0:30, 0:58, 1:40)
  assert.strictEqual(s.m3.minute, 3); assert.strictEqual(s.players.p1.m3.gold, 0); assert.strictEqual(s.players.p2.m3.gold, 0);
});

test('m3 §4, §7 (round 5): no war chest; the spell charge comes at 0:30 and banks at most 1; after a cast it never returns', function () {
  let s = mk(MID, { clock: null });
  let r = burn(s, 20); s = r.s;
  assert.strictEqual(s.players.p1.m3.spell, 1); assert.strictEqual(s.players.p2.m3.gold, 0);
  assert.ok(!r.evs.some(function (e) { return e.t === 'm3chest'; }));
  r = burn(s, 19); s = r.s;
  assert.strictEqual(s.players.p1.m3.spell, 1, 'a charge that arrives while one is held is lost');
  assert.ok(r.evs.some(function (e) { return e.t === 'm3charge' && e.lost; }));
  // cast once → never granted again (one spell per match)
  s.players.p1.m3.casts = 1; s.players.p1.m3.spell = 0; s.players.p2.m3.casts = 1; s.players.p2.m3.spell = 0;
  r = burn(s, 40); s = r.s;
  assert.strictEqual(s.players.p1.m3.spell, 0); assert.strictEqual(s.players.p2.m3.spell, 0);
  assert.ok(!r.evs.some(function (e) { return e.t === 'm3charge'; }));
  assert.strictEqual(E.m3.spell(s, 'p1').used, true);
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

test('m3 round 3: faster elixir in Mayhem — +1 every own turn (every second turn before)', function () {
  let s = phase(mk(MID, { clock: null }), 'mayhem');
  const e0 = [s.players.p1.elixir, s.players.p2.elixir];
  s = burn(s, 4).s;
  assert.deepStrictEqual([s.players.p1.elixir, s.players.p2.elixir], [e0[0] + 2, e0[1] + 2]);
  assert.strictEqual(CM.ELIXIR.everyMayhem, 1);
});

test('m3 §14.10: class skills recharge at every phase start (3 uses per side per match)', function () {
  let s = mk({ p1: [K1, { sq: 'd2', cls: 'R' }, { sq: 'b1', cls: 'N' }], p2: [K2, { sq: 'd7', cls: 'P' }, { sq: 'a7', cls: 'P' }, { sq: 'h6', cls: 'N' }] }, { clock: null });
  s = E.apply(s, { type: 'attack', from: 'd2', to: 'd7', skill2: 'ram', faces: [1, 20] }).state;
  assert.strictEqual(s.players.p1.m3.skills.R, false);
  assert.ok(!E.legalActions(s, { skills2: true }).some(function (a) { return a.skill2 === 'ram'; }) || s.turn === 'p2');
  s = burn(s, 19).s;
  assert.strictEqual(s.ply, 20); assert.strictEqual(s.players.p1.m3.skills.R, true);
});

test('m3 §4 (owner, score round): time-up score = enemy pieces EATEN; material of the eaten breaks a tie, then the Duel', function () {
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'f6', cls: 'N' }, { sq: 'g6', cls: 'N' }] });
  s.players.p2.m3.bounty = 5; s.players.p1.m3.gold = 20;          // bounty and gold never score
  s.players.p1.captured = [{ cls: 'P', pts: 1 }, { cls: 'P', pts: 1 }];
  s.players.p2.captured = [{ cls: 'Q', pts: 9 }];
  let r = E.apply(s, { type: 'timeUp' });
  assert.strictEqual(r.state.over.score.p1.total, 2); assert.strictEqual(r.state.over.score.p2.total, 1);
  assert.strictEqual(r.state.over.winner, 'p1', 'two pawns eaten beat one queen eaten'); assert.strictEqual(r.state.over.duel, null);
  s.players.p1.captured = [{ cls: 'P', pts: 1 }];
  r = E.apply(s, { type: 'timeUp' });
  assert.strictEqual(r.state.over.winner, 'p2', 'equal kills: the eaten material decides');
  s.players.p2.captured = [{ cls: 'P', pts: 1 }];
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
