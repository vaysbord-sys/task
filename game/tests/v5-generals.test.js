/* V5 generals' banter (js/data-generals.js → BC.generals, docs/V5-generals.md): every scenario has ≥ 4 lines per pool
 * in EN and RU within the speech-bubble limits (RU ≤ 70 / EN ≤ 75 after {super}/{foe} are filled, RU without Latin);
 * analyse() detects each scenario on a hand-built position; react() is deterministic, keeps its cooldowns, never repeats
 * a line in a match and costs < 2 ms per ply over full AI-vs-AI matches. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const G = require('../js/data-generals.js').generals;
const L = require('../js/data-lines.js').lines;
const E = BC.engine, D = BC.data, AI = BC.ai;
const LATIN = /[A-Za-z]/;

// ------------------------------------------------------------------------------------------------ text
const LONG = { en: '', ru: '' };
Object.keys(D.HERO_SUPER).forEach(k => { const n = D.HERO_SUPER[k].name; if (n.en.length > LONG.en.length) LONG.en = n.en; if (n.ru.length > LONG.ru.length) LONG.ru = n.ru; });
const FOE = { en: '', ru: '' };
Object.keys(G.SHORT).forEach(k => { const s = G.SHORT[k]; if (s[0].length > FOE.en.length) FOE.en = s[0]; if (s[1].length > FOE.ru.length) FOE.ru = s[1]; });
function checkSet(set, where) {
  assert.ok(Array.isArray(set) && set.length >= 4, where + ': ≥ 4 variants (has ' + (set ? set.length : 0) + ')');
  set.forEach((x, i) => {
    const w = where + '[' + i + ']';
    assert.ok(G.MOODS.indexOf(x[0]) >= 0, w + ' mood ' + x[0]);
    assert.ok(typeof x[1] === 'string' && x[1].trim() && typeof x[2] === 'string' && x[2].trim(), w + ' EN + RU');
    const en = x[1].replace('{super}', LONG.en).replace('{foe}', FOE.en), ru = x[2].replace('{super}', LONG.ru).replace('{foe}', FOE.ru);
    assert.ok(en.length <= G.LIMITS.en, w + ' EN ' + en.length + ' > ' + G.LIMITS.en + ': ' + en);
    assert.ok(ru.length <= G.LIMITS.ru, w + ' RU ' + ru.length + ' > ' + G.LIMITS.ru + ': ' + ru);
    assert.ok(!LATIN.test(ru), w + ' Latin in RU: ' + ru);
    assert.ok(/[А-Яа-яЁё]/.test(ru), w + ' RU is Russian');
    assert.equal(/\{super\}/.test(x[1]), /\{super\}/.test(x[2]), w + ' {super} in both or neither');
    assert.equal(/\{foe\}/.test(x[1]), /\{foe\}/.test(x[2]), w + ' {foe} in both or neither');
  });
}

test('V5 generals 1: every scenario has ≥ 4 lines and ≥ 4 retorts (EN + RU, limits, no Latin in RU, valid moods)', () => {
  assert.ok(G.SCEN_IDS.length >= 29);
  const need = ['materialLead', 'bigSwing', 'comeback', 'collapse', 'kingCornered', 'kingExposed', 'enemyKingCornered', 'winningBig',
    'losingBadly', 'evenDragging', 'luckySurvival', 'enemyLuckySurvival', 'upsetKill', 'coldStreak', 'hotStreak', 'pawnFellsOfficer',
    'officerLost', 'queenLost', 'promotion', 'backfire', 'superUsed', 'enemySuper', 'elixirIdle', 'timeLow', 'firstBlood', 'quietStretch',
    'retreat', 'enemyBlunder', 'sacrifice'];
  need.forEach(id => assert.ok(G.SCENARIOS[id], 'scenario ' + id));
  G.SCEN_IDS.forEach(id => {
    const S = G.SCENARIOS[id];
    assert.ok(S.pr > 0 && [1, 0, -1].indexOf(S.val) >= 0 && S.ret >= 0 && S.ret <= 100, id + ' table row');
    checkSet(G.GENERIC[id], 'GENERIC.' + id);
    checkSet(G.RETORT[id], 'RETORT.' + id);
    if (G.ESC[id]) { checkSet(G.ESC[id].again, 'ESC.' + id + '.again'); checkSet(G.ESC[id].tradition, 'ESC.' + id + '.tradition'); }
  });
  [1, 0, -1].forEach(v => { checkSet(G.ESC_VAL[v].again, 'ESC_VAL.' + v + '.again'); checkSet(G.ESC_VAL[v].tradition, 'ESC_VAL.' + v + '.tradition'); });
  assert.ok(Object.keys(G.ESC).length >= 12, '≥ 12 scenarios with their own escalations');
});

test('V5 generals 2: every army with a general in data-lines.js has its own voice for 12 scenarios (lines + retorts)', () => {
  const armies = Object.keys(L.GENERAL).filter(a => a !== '_default');
  assert.deepEqual(armies.slice().sort(), D.ARMY_IDS.slice().sort(), 'every playable army has a general');
  armies.forEach(a => {
    assert.ok(G.POOLS[a] && G.ARMY_RETORT[a], a + ' pools');
    const ids = Object.keys(G.POOLS[a]);
    assert.ok(ids.length >= 12, a + ': ≥ 12 scenarios (' + ids.length + ')');
    ids.forEach(id => {
      assert.ok(G.SCENARIOS[id], a + '.' + id + ' is a scenario');
      checkSet(G.POOLS[a][id], 'POOLS.' + a + '.' + id);
      checkSet(G.ARMY_RETORT[a][id], 'ARMY_RETORT.' + a + '.' + id);
    });
    // the same men as BC.lines (no duplicated identity)
    assert.deepEqual(G.general(a).name, L.general(a).name);
    assert.equal(G.general(a).art, L.general(a).art);
  });
  assert.equal(G.general('nobody').name.en, L.general('nobody').name.en, 'unknown army → the court Adviser');
});

test('V5 generals 3: no line is used twice anywhere (the no-repeat memory keys on the EN text), none copies data-lines', () => {
  const en = {}, ru = {}, old = new Set();
  Object.keys(L.GENERAL).forEach(a => Object.keys(L.GENERAL[a].lines).forEach(e => L.GENERAL[a].lines[e].forEach(p => { old.add(p[0]); old.add(p[1]); })));
  const add = (w, set) => (set || []).forEach(x => {
    assert.ok(!en[x[1]], 'duplicate EN ' + w + ' / ' + en[x[1]] + ': ' + x[1]); en[x[1]] = w;
    assert.ok(!ru[x[2]], 'duplicate RU ' + w + ' / ' + ru[x[2]] + ': ' + x[2]); ru[x[2]] = w;
    assert.ok(!old.has(x[1]) && !old.has(x[2]), w + ' copies a data-lines.js line');
  });
  G.SCEN_IDS.forEach(id => { add('G.' + id, G.GENERIC[id]); add('R.' + id, G.RETORT[id]); if (G.ESC[id]) { add('E.' + id, G.ESC[id].again); add('E.' + id, G.ESC[id].tradition); } });
  [1, 0, -1].forEach(v => { add('V' + v, G.ESC_VAL[v].again); add('V' + v, G.ESC_VAL[v].tradition); });
  Object.keys(G.POOLS).forEach(a => { Object.keys(G.POOLS[a]).forEach(id => add(a + '.' + id, G.POOLS[a][id])); Object.keys(G.ARMY_RETORT[a]).forEach(id => add('R' + a + '.' + id, G.ARMY_RETORT[a][id])); });
  assert.ok(Object.keys(en).length >= 600, 'a big graph: ' + Object.keys(en).length + ' lines');
});

// ------------------------------------------------------------------------------------------------ analyse() fixtures
function match(p1, p2, extra) {
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v4', seed: 77, armies: { p1: 'tokugawa', p2: 'china' }, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
function asTurn(s, side) { const c = E.clone(s); c.turn = side; return c; }
/** the first face pair (attacker, defender) whose attack satisfies pred(combat event) → E.apply result */
function rollUntil(s, act, pred) {
  for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) {
    const r = E.apply(s, Object.assign({ faces: [a, d] }, act));
    const cb = r.events.find(e => e.t === 'combat');
    if (cb && pred(cb)) return r;
  }
  throw new Error('no faces for ' + JSON.stringify(act));
}
const ids = (prev, next, ev, side, ctx) => G.analyse(prev, next, ev, side, ctx).map(t => t.id);
const has = (list, id, msg) => assert.ok(list.indexOf(id) >= 0, (msg || '') + ' expected ' + id + ' in [' + list.join(', ') + ']');
const hasNot = (list, id, msg) => assert.ok(list.indexOf(id) < 0, (msg || '') + ' unexpected ' + id + ' in [' + list.join(', ') + ']');

test('V5 generals 4: analyse — losses and captures (queen, officer, pawn fells officer, upset, first blood, capture)', () => {
  // a p2 pawn on e5 K.O.s the p1 queen on d4 (P → Q K.O. is 105/400 = 26 %: an upset)
  let s = asTurn(match([{ sq: 'd4', cls: 'Q' }, { sq: 'a1', cls: 'K' }, { sq: 'b2', cls: 'P' }], [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }]), 'p2');
  let r = rollUntil(s, { type: 'attack', from: 'e5', to: 'd4' }, c => c.killedDef);
  const cb = r.events.find(e => e.t === 'combat');
  assert.ok(cb.ko <= 0.35, 'P→Q is a long shot: ' + cb.ko);
  let a1 = ids(s, r.state, r.events, 'p1'), a2 = ids(s, r.state, r.events, 'p2');
  has(a1, 'queenLost'); hasNot(a1, 'capture');
  has(a2, 'upsetKill'); has(a2, 'pawnFellsOfficer'); has(a2, 'capture'); has(a2, 'firstBlood'); has(a2, 'bigSwing');
  hasNot(ids(s, r.state, r.events, 'p2', { stats: Object.assign(G.newStats(), { deaths: 3 }) }), 'firstBlood', 'not the first death');
  // first blood goes to the killer only
  hasNot(a1, 'firstBlood');
  // a p1 queen K.O.s a p2 rook: officer lost for p2, capture for p1
  s = match([{ sq: 'd4', cls: 'Q' }, { sq: 'a1', cls: 'K' }], [{ sq: 'd5', cls: 'R' }, { sq: 'h8', cls: 'K' }]);
  r = rollUntil(s, { type: 'attack', from: 'd4', to: 'd5' }, c => c.killedDef);
  has(ids(s, r.state, r.events, 'p2'), 'officerLost');
  has(ids(s, r.state, r.events, 'p1'), 'capture');
  // a pawn K.O.s a knight: pawn fells officer
  s = match([{ sq: 'd4', cls: 'P' }, { sq: 'a1', cls: 'K' }], [{ sq: 'e5', cls: 'N' }, { sq: 'h8', cls: 'K' }]);
  r = rollUntil(s, { type: 'attack', from: 'd4', to: 'e5' }, c => c.killedDef);
  has(ids(s, r.state, r.events, 'p1'), 'pawnFellsOfficer');
  has(ids(s, r.state, r.events, 'p2'), 'officerLost');
});

test('V5 generals 5: analyse — dice luck (lucky survival both ways, backfire, cold and hot streaks, supers)', () => {
  // Q → P is a 83.5 % K.O.; a miss = lucky survival for the pawn's side, the enemy's lucky survival for the queen's side
  let s = match([{ sq: 'd4', cls: 'Q' }, { sq: 'a1', cls: 'K' }], [{ sq: 'd5', cls: 'P' }, { sq: 'h8', cls: 'K' }]);
  let r = rollUntil(s, { type: 'attack', from: 'd4', to: 'd5' }, c => !c.killedDef && c.kind === 'none');
  has(ids(s, r.state, r.events, 'p2'), 'luckySurvival');
  has(ids(s, r.state, r.events, 'p1'), 'enemyLuckySurvival');
  // cold streak: the 3rd failed attack in a row
  const st2 = Object.assign(G.newStats(), { fail: { p1: 2, p2: 0 } });
  has(ids(s, r.state, r.events, 'p1', { stats: st2 }), 'coldStreak');
  hasNot(ids(s, r.state, r.events, 'p1', { stats: G.newStats() }), 'coldStreak');
  assert.equal(G.advance(st2, r.events).fail.p1, 3);
  // backfire: the attacker hurts himself
  s = match([{ sq: 'd4', cls: 'N' }, { sq: 'a1', cls: 'K' }], [{ sq: 'e6', cls: 'N' }, { sq: 'h8', cls: 'K' }]);
  r = rollUntil(s, { type: 'attack', from: 'd4', to: 'e6' }, c => c.kind === 'backfire');
  has(ids(s, r.state, r.events, 'p1'), 'backfire');
  // hot streak: the 3rd K.O. in a row
  r = rollUntil(s, { type: 'attack', from: 'd4', to: 'e6' }, c => c.killedDef);
  has(ids(s, r.state, r.events, 'p1', { stats: Object.assign(G.newStats(), { ko: { p1: 2, p2: 0 } }) }), 'hotStreak');
  hasNot(ids(s, r.state, r.events, 'p1', { stats: Object.assign(G.newStats(), { ko: { p1: 0, p2: 0 } }) }), 'hotStreak');
  // a super at 5 elixir: ours for the attacker, theirs for the defender, with the hero super's name (Ii Naomasa: «Красный чёрт»)
  const s5 = E.clone(s); s5.players.p1.elixir = 5;
  const sup = E.superOf(s5, 'd4');
  r = E.apply(s5, { type: 'attack', from: 'd4', to: 'e6', super: true, faces: [10, 10] });
  const t1 = G.analyse(s5, r.state, r.events, 'p1').find(t => t.id === 'superUsed');
  assert.ok(t1, 'superUsed'); assert.equal(t1.superName.ru, sup.name.ru); assert.equal(t1.superName.en, sup.name.en);
  const said = G.react({ prev: s5, next: r.state, events: r.events, armies: { p1: 'tokugawa', p2: 'china' }, memory: G.newMemory(), only: 'p1' });
  assert.equal(said[0].scenario, 'superUsed');
  const raw = G.GENERIC.superUsed.concat(G.POOLS.tokugawa.superUsed).find(x => x[1].replace('{super}', sup.name.en) === said[0].text.en);
  assert.ok(raw, 'a superUsed line: ' + said[0].text.en);
  if (raw[2].indexOf('{super}') >= 0) assert.ok(said[0].text.ru.indexOf(sup.name.ru) >= 0, 'the super is named: ' + said[0].text.ru);
  has(ids(s5, r.state, r.events, 'p2'), 'enemySuper');
});

test('V5 generals 6: analyse — kings (cornered, exposed, hit) and the board as a whole', () => {
  // p1 King a1: a p2 queen on c3 and rook on h1 leave it one safe square and attack it
  const quiet = match([{ sq: 'a1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }, { sq: 'g7', cls: 'Q' }, { sq: 'h7', cls: 'R' }]);
  const boxed = match([{ sq: 'a1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }, { sq: 'c3', cls: 'Q' }, { sq: 'h1', cls: 'R' }]);
  assert.equal(G.feat(boxed).king.p1.cornered, true);
  assert.equal(G.feat(quiet).king.p1.cornered, false);
  has(ids(quiet, boxed, [], 'p1'), 'kingCornered');
  has(ids(quiet, boxed, [], 'p2'), 'enemyKingCornered');
  hasNot(ids(boxed, boxed, [], 'p1'), 'kingCornered', 'only when it becomes cornered');
  // exposed: a rook on the King's file
  const open = match([{ sq: 'e1', cls: 'K' }, { sq: 'a2', cls: 'P' }], [{ sq: 'h8', cls: 'K' }, { sq: 'e8', cls: 'R' }]);
  const shut = match([{ sq: 'e1', cls: 'K' }, { sq: 'a2', cls: 'P' }], [{ sq: 'h8', cls: 'K' }, { sq: 'a8', cls: 'R' }]);
  const ex = ids(shut, open, [], 'p1');
  has(ex, 'kingExposed'); hasNot(ex, 'kingCornered');
  // the King is struck but survives
  const s = asTurn(match([{ sq: 'd5', cls: 'K' }], [{ sq: 'h8', cls: 'K' }, { sq: 'd6', cls: 'R' }]), 'p2');
  const r = rollUntil(s, { type: 'attack', from: 'd6', to: 'd5' }, c => !c.killedDef && (c.dmgDef > 0 || c.armourCrack === 'def'));
  has(ids(s, r.state, r.events, 'p1'), 'kingHit');
});

test('V5 generals 7: analyse — material (lead, big swing, comeback, collapse, winning big, losing badly, dragging)', () => {
  const K = [{ sq: 'a1', cls: 'K' }], K2 = [{ sq: 'h8', cls: 'K' }];
  const even = match(K.concat([{ sq: 'b2', cls: 'P' }]), K2.concat([{ sq: 'g7', cls: 'P' }]));
  const p2up3 = match(K.concat([{ sq: 'b2', cls: 'P' }]), K2.concat([{ sq: 'g7', cls: 'P' }, { sq: 'g8', cls: 'N' }]));
  const p1up3 = match(K.concat([{ sq: 'b2', cls: 'P' }, { sq: 'b1', cls: 'N' }]), K2.concat([{ sq: 'g7', cls: 'P' }]));
  const p1up9 = match(K.concat([{ sq: 'b2', cls: 'P' }, { sq: 'd1', cls: 'Q' }]), K2.concat([{ sq: 'g7', cls: 'P' }]));
  has(ids(p2up3, even, [], 'p1'), 'comeback');
  has(ids(p2up3, even, [], 'p2'), 'collapse');
  has(ids(even, p1up3, [], 'p1'), 'materialLead');
  const big = ids(even, p1up9, [], 'p1');
  has(big, 'winningBig'); has(big, 'bigSwing');
  has(ids(even, p1up9, [], 'p2'), 'losingBadly');
  hasNot(ids(even, even, [], 'p1'), 'materialLead');
  const a = E.clone(even), b = E.clone(even); a.ply = 23; b.ply = 24;
  has(ids(a, b, [], 'p1'), 'evenDragging');
  b.ply = 25; a.ply = 24;
  hasNot(ids(a, b, [], 'p1'), 'evenDragging', 'only on the 12-ply mark');
});

test('V5 generals 8: analyse — moves (retreat, sacrifice / enemy blunder, promotion) and the clock, elixir, quiet', () => {
  // a p1 knight on d4 hit by a p2 pawn on e5 hops to b3 (safe)
  let s = match([{ sq: 'd4', cls: 'N' }, { sq: 'a1', cls: 'K' }], [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }]);
  let r = E.apply(s, { type: 'move', from: 'd4', to: 'b3' });
  has(ids(s, r.state, r.events, 'p1'), 'retreat');
  // a p1 knight walks onto c3, which a p2 pawn on d4 attacks and nobody defends
  s = match([{ sq: 'b1', cls: 'N' }, { sq: 'h1', cls: 'K' }], [{ sq: 'd4', cls: 'P' }, { sq: 'h8', cls: 'K' }]);
  r = E.apply(s, { type: 'move', from: 'b1', to: 'c3' });
  has(ids(s, r.state, r.events, 'p1'), 'sacrifice');
  has(ids(s, r.state, r.events, 'p2'), 'enemyBlunder');
  hasNot(ids(s, r.state, r.events, 'p1'), 'enemyBlunder');
  // promotion
  s = match([{ sq: 'a7', cls: 'P' }, { sq: 'h1', cls: 'K' }], [{ sq: 'h8', cls: 'K' }]);
  r = E.apply(s, { type: 'move', from: 'a7', to: 'a8' });
  assert.ok(r.events.some(e => e.t === 'promote'), 'the engine promoted');
  has(ids(s, r.state, r.events, 'p1'), 'promotion');
  hasNot(ids(s, r.state, r.events, 'p2'), 'promotion');
  // time low: once, when the clock first drops to ≤ 60 s
  has(ids(s, r.state, r.events, 'p1', { timeLeftMs: 55000 }), 'timeLow');
  hasNot(ids(s, r.state, r.events, 'p1', { timeLeftMs: 55000, stats: Object.assign(G.newStats(), { timeLow: true }) }), 'timeLow');
  hasNot(ids(s, r.state, r.events, 'p1', { timeLeftMs: 120000 }), 'timeLow');
  // a long quiet stretch (8 plies without an attack)
  has(ids(s, r.state, r.events, 'p1', { stats: Object.assign(G.newStats(), { quiet: 7 }) }), 'quietStretch');
  // elixir full and unused for 3 own turns
  const p = E.clone(s), n = E.clone(r.state); p.players.p1.fullTurns = 2; n.players.p1.fullTurns = 3;
  has(ids(p, n, [], 'p1'), 'elixirIdle');
  // tags are sorted by priority, carry the side, and analyse() never mutates its inputs
  const snap = JSON.stringify(s), t = G.analyse(s, r.state, r.events, 'p1', { timeLeftMs: 55000 });
  assert.equal(JSON.stringify(s), snap);
  for (let i = 1; i < t.length; i++) assert.ok(t[i - 1].pr >= t[i].pr);
  t.forEach(x => assert.equal(x.side, 'p1'));
});

// ------------------------------------------------------------------------------------------------ react() over full matches
function playMatch(seed, armies, lv) {
  let s = E.newMatch({ tier: 'v4', board: 'sekigahara8', mode: 'ai', seed, armies, ai: { p1: lv, p2: lv }, human: [], clock: { ms: D.MATCH_MS } });
  const mem = G.newMemory(), out = [];
  let clock = D.MATCH_MS, guard = 0, ms = 0, plies = 0;
  while (!s.over && guard++ < 300 && clock > 0) {
    const a = AI.plan(s, lv, null, { timeLeftMs: clock }).action;
    const r = E.apply(s, a);
    const t0 = process.hrtime.bigint();
    const res = G.react({ prev: s, next: r.state, events: r.events, side: 'p1', mover: s.turn, armies, memory: mem, timeLeftMs: clock });
    ms += Number(process.hrtime.bigint() - t0) / 1e6;
    if (res.length) out.push({ ply: r.state.ply, res });
    s = r.state; plies++; clock -= 4000;
  }
  return { out, mem, plies, ms };
}

test('V5 generals 9: react() over full AI-vs-AI matches — deterministic, cooldowns, no repeats, retorts, < 2 ms per ply', () => {
  const games = [[5101, { p1: 'tokugawa', p2: 'maurya' }], [5102, { p1: 'china', p2: 'tokugawa' }], [5103, { p1: 'maurya', p2: 'china' }]];
  let plies = 0, ms = 0, lines = 0, retorts = 0;
  const armiesSeen = new Set(), scen = new Set();
  games.forEach(([seed, armies]) => {
    const A = playMatch(seed, armies, 'rookie'), B = playMatch(seed, armies, 'rookie');
    assert.deepEqual(A.out, B.out, 'same seed, same banter');
    plies += A.plies; ms += A.ms;
    assert.ok(A.out.length > 0, 'the generals speak');
    assert.ok(A.out.length <= Math.ceil(A.plies / 2), '≤ 1 exchange per 2 plies on average: ' + A.out.length + ' / ' + A.plies);
    const seen = new Set();
    let last = -99;
    A.out.forEach(({ ply, res }) => {
      const first = res[0], S = G.SCENARIOS[first.scenario];
      assert.equal(first.role, 'line'); assert.equal(first.delayMs, 0);
      assert.ok(ply - last >= (S.brk ? 1 : 2), 'cooldown at ply ' + ply + ' (' + first.scenario + ')');
      last = ply;
      assert.ok(res.length <= 2);
      if (res[1]) {
        assert.equal(res[1].role, 'retort'); assert.equal(res[1].delayMs, G.RETORT_MS);
        assert.notEqual(res[1].side, first.side, 'the retort comes from the other general');
        assert.equal(res[1].scenario, first.scenario);
        retorts++;
      }
      res.forEach(x => {
        assert.ok(['p1', 'p2'].indexOf(x.side) >= 0 && x.army === armies[x.side], 'speaker army');
        assert.ok(G.MOODS.indexOf(x.mood) >= 0);
        assert.ok(x.text.en && x.text.ru && !/\{|\}/.test(x.text.en + x.text.ru), 'filled text');
        assert.ok(x.text.ru.length <= G.LIMITS.ru && x.text.en.length <= G.LIMITS.en);
        assert.ok(!seen.has(x.text.en), 'no exact repeat in a match: ' + x.text.en);
        seen.add(x.text.en);
        armiesSeen.add(x.army);
      });
      scen.add(first.scenario); lines++;
    });
  });
  assert.ok(retorts > 0 && retorts < lines, 'some lines get a retort, not all: ' + retorts + ' / ' + lines);
  assert.equal(armiesSeen.size, 3, 'every general gets a word in');
  assert.ok(scen.size >= 6, 'varied scenarios: ' + [...scen].join(', '));
  assert.ok(ms / plies < 2, 'react() ' + (ms / plies).toFixed(3) + ' ms per ply');
});

test('V5 generals 10: react() — cooldown breakers, escalation on repeats, only/side options, over, empty input', () => {
  const quiet = match([{ sq: 'a1', cls: 'K' }, { sq: 'b2', cls: 'P' }], [{ sq: 'h8', cls: 'K' }, { sq: 'g7', cls: 'Q' }, { sq: 'h7', cls: 'R' }]);
  const boxed = match([{ sq: 'a1', cls: 'K' }, { sq: 'b2', cls: 'P' }], [{ sq: 'h8', cls: 'K' }, { sq: 'c3', cls: 'Q' }, { sq: 'h1', cls: 'R' }]);
  const at = (s, ply) => { const c = E.clone(s); c.ply = ply; return c; };
  const armies = { p1: 'tokugawa', p2: 'china' };
  // a minor scenario at ply 10, then a cornered king at ply 11: the breaker speaks despite the cooldown
  const mem = G.newMemory();
  mem.last = 10;
  let r = G.react({ prev: at(quiet, 10), next: at(boxed, 11), events: [], armies, memory: mem });
  assert.ok(r.length >= 1 && ['kingCornered', 'enemyKingCornered'].indexOf(r[0].scenario) >= 0, 'breaker: ' + JSON.stringify(r[0]));
  // a non-breaker one ply after a line stays silent
  const m2 = G.newMemory(); m2.last = 20;
  const even = at(quiet, 20), lead = match([{ sq: 'a1', cls: 'K' }, { sq: 'b2', cls: 'P' }, { sq: 'b1', cls: 'N' }], [{ sq: 'h8', cls: 'K' }, { sq: 'g7', cls: 'Q' }, { sq: 'h7', cls: 'R' }]);
  const leadQ = E.clone(lead); leadQ.board = leadQ.board.map(p => (p && p.cls === 'Q' ? null : p)); leadQ.ply = 21;   // p1 +3 after the queen vanishes: materialLead
  assert.deepEqual(G.react({ prev: even, next: leadQ, events: [], armies, memory: m2, only: 'p1' }).filter(x => x.role === 'line' && !G.SCENARIOS[x.scenario].brk), []);
  // escalation: the same scenario for the same side a 2nd and 3rd time picks from ESC «again» / «tradition»
  const m3 = G.newMemory(), got = [];
  for (let k = 0; k < 3; k++) {
    const res = G.react({ prev: at(quiet, 30 + k * 10), next: at(boxed, 31 + k * 10), events: [], armies, memory: m3, only: 'p1' });
    assert.equal(res[0].scenario, 'kingCornered'); assert.equal(res[0].side, 'p1');
    got.push(res[0]);
  }
  assert.deepEqual(got.map(x => x.n), [1, 2, 3]);
  const esc = G.ESC.kingCornered;
  assert.ok(esc.again.some(x => x[1] === got[1].text.en), '2nd time: an «again» line: ' + got[1].text.en);
  assert.ok(esc.tradition.some(x => x[1] === got[2].text.en), '3rd time: a «tradition» line: ' + got[2].text.en);
  // over → silent (the results screen has its own lines); bad input → []
  const over = at(boxed, 51); over.over = { winner: 'p2', reason: 'regicide' };
  assert.deepEqual(G.react({ prev: at(quiet, 50), next: over, events: [], armies, memory: G.newMemory() }), []);
  assert.deepEqual(G.react({}), []);
  assert.deepEqual(G.react({ prev: null, next: boxed }), []);
  // the analysers are cheap enough to run without a memory object
  assert.ok(Array.isArray(G.react({ prev: at(quiet, 60), next: at(boxed, 61), events: [] })));
});
