'use strict';
// BUILD_SPEC §12.1 determinism.test.js, §7 (GDD §8.1 C10)
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, R = BC.rng;

const CONFIGS = [
  { board: 'sekigahara8', tier: 1 }, { board: 'sekigahara8', tier: 2 }, { board: 'sekigahara8', tier: 3 },
  // V3 §2.9 (8×8 only): the three former 6×6 configs became the V3 tier (elixir, specials, PERFECT, material, timeUp) and the
  // v2 basic / quick tiers; the skirmish moved to skirmish8 with the enemy lineup remapped (file +1, rank +2). No golden hashes
  // are stored here: the checks are replay equality, so nothing had to be re-recorded.
  { board: 'sekigahara8', tier: 'v3', clock: { ms: 300000 } }, { board: 'sekigahara8', tier: 'basic' }, { board: 'sekigahara8', tier: 'v3', clock: { ms: 300000 }, armies: { p1: 'maurya', p2: 'tokugawa' } },
  // V4 (docs/V4-combat.md §5.1): the opposed two-dice tier, Quick-play shape and a mission-shaped skirmish8 setup
  { board: 'sekigahara8', tier: 'v4', clock: { ms: 300000 } }, { board: 'sekigahara8', tier: 'v4', clock: { ms: 300000 }, armies: { p1: 'china', p2: 'maurya' } },
  { board: 'skirmish8', tier: 1, mode: 'skirmish', armies: { p1: 'crew', p2: 'west' },
    skirmish: { initiator: 'p2', cap: 12, levels: true, shots: 1, tongue: 2, terrain: { forest: ['b4'], palisade: ['e5'], water: ['a3'], ford: ['d3'] },
      stratagems: ['ibukiFog', 'signalSmoke', 'peach', 'kunitomoVolley'] },
    setup: { p1: [{ sq: 'c1', cls: 'K', crewUid: 'hero', lvl: 2, skills: ['niten', 'arquebus'] }, { sq: 'a2', cls: 'P', lvl: 3, skills: ['sutemi'] }, { sq: 'b2', cls: 'P' },
      { sq: 'd2', cls: 'B', lvl: 3, skills: ['longShaft'] }, { sq: 'e1', cls: 'N', skills: ['yabusame'] }, { sq: 'f1', cls: 'R', skills: ['ninetyWinters'] }, { sq: 'b1', cls: 'Q', skills: ['kabukiSwap'] }],
    p2: [{ sq: 'e8', cls: 'R', lvl: 3, leader: true, skills: ['ironClub'] }, { sq: 'd8', cls: 'B', lvl: 2, skills: ['palanquin'] }, { sq: 'c7', cls: 'P' }, { sq: 'd7', cls: 'P' }, { sq: 'e7', cls: 'P' }, { sq: 'f7', cls: 'P', lvl: 2 }] } }
];

function randomGame(g) {
  const cfg = Object.assign({ seed: 7000 + g }, CONFIGS[g % CONFIGS.length]);
  const rnd = R.mulberry32(g * 2654435761 >>> 0);
  let s = E.newMatch(cfg);
  const actions = [];
  const len = 20 + (g % 50);
  for (let k = 0; k < len && !s.over; k++) {
    const list = E.legalActions(s, { specials: true });
    const a = Object.assign({}, list[Math.floor(rnd() * list.length)]);
    if ((a.type === 'attack' || (a.type === 'skill' && a.id === 'arquebus')) && rnd() < 0.2) a.face = 1 + Math.floor(rnd() * 20);   // table dice
    if (a.type === 'attack' && (cfg.tier === 'v3' || cfg.tier === 'v4') && rnd() < 0.5) a.power = true;     // V3/V4: PERFECT is a trusted MOD flag
    actions.push(a);
    s = E.apply(s, a).state;
  }
  if (cfg.clock && !s.over && g % 3 === 0) { const t = { type: 'timeUp' }; actions.push(t); s = E.apply(s, t).state; }   // V3: 0:00
  return { cfg, actions, final: s };
}
function replay(cfg, actions) {
  let s = E.newMatch(cfg);
  const evs = [];
  for (const a of actions) { const r = E.apply(s, a); s = r.state; evs.push(r.events); }
  return { s, evs };
}

test('500 random legal action sequences replay to deep-equal states (twice)', () => {
  let plies = 0, rolls = 0;
  for (let g = 0; g < 500; g++) {
    const { cfg, actions, final } = randomGame(g);
    const a = replay(cfg, actions), b = replay(cfg, actions);
    assert.deepEqual(a.s, b.s, 'game ' + g);
    assert.deepEqual(a.evs, b.evs, 'events of game ' + g);
    assert.deepEqual(a.s, final, 'game ' + g + ' vs original run');
    assert.deepEqual(structuredClone(a.s), a.s, 'state is structuredClone-safe');
    assert.deepEqual(JSON.parse(JSON.stringify(a.s)), a.s, 'state is JSON-safe');
    plies += actions.length;
    rolls += a.evs.flat().filter(e => e.t === 'combat' || e.t === 'roll').length;
  }
  assert.ok(plies > 15000 && rolls > 1000, `coverage: ${plies} plies, ${rolls} rolls`);
});

test('apply() never mutates its input; io.sim gives the same rules', () => {
  for (let g = 0; g < 60; g++) {
    const { cfg, actions } = randomGame(g);
    let s = E.newMatch(cfg);
    for (const a of actions) {
      const before = structuredClone(s);
      const full = E.apply(s, a), sim = E.apply(s, a, { sim: true });
      assert.deepEqual(s, before);
      const strip = x => { const y = structuredClone(x); y.log = []; y.chronicle = []; return y; };
      assert.deepEqual(strip(sim.state), strip(full.state));
      s = full.state;
    }
  }
});

test('dice are a pure function of (seed, ply, k)', () => {
  assert.equal(R.d20(1, 2, 3), 19);
  assert.equal(R.hash32(1, 2, 3), 595333698);
  for (let k = 0; k < 100; k++) assert.equal(R.d20(42, k, k * 3), R.d20(42, k, k * 3));
  const counts = new Array(21).fill(0);
  for (let k = 0; k < 20000; k++) counts[R.d20(9, k >> 3, k & 7)]++;
  for (let f = 1; f <= 20; f++) assert.ok(Math.abs(counts[f] - 1000) < 120, 'face ' + f + ': ' + counts[f]);
  const rnd = R.mulberry32(5), x = rnd(), rnd2 = R.mulberry32(5);
  assert.equal(rnd2(), x);
});

test('undo guard: quiet → AI rolls → refused; quiet → AI quiet → allowed and the snapshot is intact', () => {
  const s0 = E.newMatch({ board: 'sekigahara8', tier: 2, seed: 77, setup: {
    p1: [{ sq: 'd1', cls: 'K' }, { sq: 'a2', cls: 'P' }, { sq: 'c3', cls: 'P' }],
    p2: [{ sq: 'c6', cls: 'K' }, { sq: 'd5', cls: 'P' }, { sq: 'f5', cls: 'P' }] } });
  const frozen = structuredClone(s0);
  const stack = [{ state: s0, events: [] }];
  const mv = (st, from, to) => E.apply(st, { type: 'move', from, to }).state;
  // quiet move → AI quiet → allowed; restoring gives back the untouched pre-move state
  let s = mv(s0, 'a2', 'a3');
  assert.equal(E.canUndo(stack, s), true);
  s = mv(s, 'f5', 'f4');
  assert.equal(E.canUndo(stack, s), true);
  assert.deepEqual(stack[0].state, frozen);
  // quiet move → AI rolls → refused ("Rolls are final")
  let t = mv(s0, 'c3', 'c4');
  const ai = E.apply(t, { type: 'attack', from: 'd5', to: 'c4' });
  assert.equal(E.canUndo(stack, ai.state), false);
  // the human's own roll closes undo too
  const u = mv(mv(s0, 'a2', 'a3'), 'd5', 'd4');
  const snap = [stack[0], { state: u, events: [] }];
  assert.equal(E.canUndo(snap, u), true);
  assert.equal(E.canUndo(snap, E.apply(u, { type: 'attack', from: 'c3', to: 'd4' }).state), false);
  assert.equal(E.canUndo([], u), false);
  // undo never re-rolls: the same action from the restored snapshot meets the same die
  const f1 = E.apply(u, { type: 'attack', from: 'c3', to: 'd4' }).events.find(e => e.t === 'combat').face;
  const f2 = E.apply(structuredClone(snap[1].state), { type: 'attack', from: 'c3', to: 'd4' }).events.find(e => e.t === 'combat').face;
  assert.equal(f1, f2);
  assert.equal(f1, R.d20(77, u.ply, 0));
});

/* V4 golden (recorded once on 2026-12-02 with the V4 engine, docs/V4-combat.md §5.1). A seeded v4 game of random legal
 * actions: the first 12 combat face pairs [attacker, defender], the bands, and the final material must never drift. If a
 * deliberate rule change moves these, re-record them here and say why in the change notes. */
test('V4 golden: a seeded v4 game replays the recorded faces, bands and material', () => {
  const cfg = { board: 'sekigahara8', tier: 'v4', seed: 4242, clock: { ms: 300000 } };
  const rnd = R.mulberry32(4242);
  let s = E.newMatch(cfg);
  const faces = [], bands = [];
  for (let k = 0; k < 160 && !s.over; k++) {
    const list = E.legalActions(s, { specials: true });
    const atks = list.filter(a => a.type === 'attack');
    const pool = atks.length && rnd() < 0.6 ? atks : list;
    const a = Object.assign({}, pool[Math.floor(rnd() * pool.length)]);
    if (a.type === 'attack' && rnd() < 0.5) a.power = true;
    const r = E.apply(s, a);
    r.events.filter(e => e.t === 'combat').forEach(e => { faces.push(e.faces); bands.push(e.band); });
    s = r.state;
  }
  const got = { faces: faces.slice(0, 12), bands: bands.slice(0, 12), m1: E.material(s, 'p1').pts, m2: E.material(s, 'p2').pts, ply: s.ply, over: s.over && s.over.reason };
  assert.deepEqual(got, GOLDEN4);
});
const GOLDEN4 = {"faces":[[1,20],[13,9],[13,13],[8,6],[6,20],[13,16],[14,3],[11,19],[8,17],[6,18],[12,6],[18,19]],"bands":["miss","crit","graze","heavy","miss","hit","crit","graze","miss","miss","heavy","graze"],"m1":27,"m2":27,"ply":78,"over":"regicide"};
