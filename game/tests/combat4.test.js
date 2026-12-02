/* combat4.test.js — docs/V4-combat.md §5.1: the opposed two-dice roll (tier v4). Every expected number is an exact count
 * over the 400 face pairs from docs/v4-proto/ref-tables.txt (the judge's reference implementation v4-combat-ref.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, RNG = BC.rng;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
const L = ['P', 'N', 'B', 'R', 'Q', 'K'];
/** a v4 match: p1 attacker of class a on d4, p2 defender of class d on a square class a can attack; Kings far away */
const TGT = { P: 'e5', N: 'e6', B: 'e5', R: 'd5', Q: 'd5', K: 'd5' };
function duel(a, d, ax, dx, extra) {
  const p1 = [Object.assign({ sq: 'd4', cls: a }, ax || {})], p2 = [Object.assign({ sq: TGT[a], cls: d }, dx || {})];
  if (a !== 'K') p1.push({ sq: 'a1', cls: 'K' });
  if (d !== 'K') p2.push({ sq: 'h8', cls: 'K' });
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v4', seed: 41, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } }, extra || {}));
}
const atk = (s, a, o) => Object.assign({ type: 'attack', from: 'd4', to: TGT[a] }, o || {});
const cnt = o => { const c = {}; Object.keys(o.p).forEach(k => { c[k] = Math.round(o.p[k] * 400); }); return c; };
const EVEN = { backfire: 21, miss: 84, graze: 124, hit: 51, heavy: 42, crit: 78 };

test('C4 1: even bands for P–P, N–N, R–R, Q–Q are {backfire 21, miss 84, graze 124, hit 51, heavy 42, crit 78}; K.O. 171', () => {
  for (const c of ['P', 'N', 'R', 'Q']) {
    const s = duel(c, c), o = E.odds(s, 'd4', TGT[c]);
    assert.equal(o.v, 4); assert.equal(o.opposed, true);
    assert.deepEqual(cnt(o), EVEN, c);
    assert.equal(Math.round(o.ko * 400), 171, c);
    assert.deepEqual(Object.keys(o.kinds).map(k => Math.round(o.kinds[k] * 400)), [171, 124, 84, 21], c + ' kinds ko/wound/none/backfire');
    const sp = Object.values(o.p).reduce((x, y) => x + y, 0), sk = Object.values(o.kinds).reduce((x, y) => x + y, 0);
    assert.ok(Math.abs(sp - 1) < 1e-12 && Math.abs(sk - 1) < 1e-12);
  }
  const nn = E.odds(duel('N', 'N'), 'd4', 'e6');
  assert.equal(nn.eDmg.toFixed(3), '1.903');
  assert.deepEqual(nn.dmg, { graze: 2, hit: 3, heavy: 4, crit: 'ko' });
});

test('C4 2: one-shot K.O. counts, full 6×6 grid (plain attack, full HP)', () => {
  const G = {
    P: [171, 105, 105, 91, 78, 0], N: [309, 171, 171, 153, 136, 0], B: [309, 171, 171, 153, 136, 0],
    R: [322, 190, 190, 171, 153, 0], Q: [334, 210, 210, 190, 171, 0], K: [309, 171, 171, 153, 136, 0]
  };
  for (const a of L) L.forEach((d, j) => {
    const o = E.odds(duel(a, d), 'd4', TGT[a]);
    assert.equal(Math.round(o.ko * 400), G[a][j], a + '→' + d);
    assert.equal(Math.round(E.combat4({ cls: a }, { cls: d }).ko * 400), G[a][j], 'combat4 ' + a + '→' + d);
  });
  // PERFECT / special / both on an even fight (§1.6)
  const s = duel('N', 'N');
  assert.equal(Math.round(E.odds(s, 'd4', 'e6', { power: true }).ko * 400), 190);
  assert.equal(Math.round(E.odds(s, 'd4', 'e6', { special: true }).ko * 400), 334);
  assert.equal(Math.round(E.odds(s, 'd4', 'e6', { special: true, power: true }).ko * 400), 345);
  assert.equal(Math.round(E.odds(duel('N', 'N', { stars: 3 }), 'd4', 'e6').ko * 400), 229, 'N with 3★ vs N');
  assert.deepEqual(cnt(E.odds(duel('Q', 'P'), 'd4', 'd5')), E.combat4({ cls: 'Q' }, { cls: 'P' }).counts);
});

test('C4 3: brute force — apply() with all 400 faces reproduces odds().p, odds().kinds, bandGrid and kindGrid', () => {
  const pairs = [['P', 'P'], ['N', 'Q'], ['Q', 'P'], ['R', 'K'], ['K', 'B'], ['P', 'K']];
  const BCH = D.COMBAT4.CHAR, KCH = D.COMBAT4.KCHAR;
  for (const [a, d] of pairs) for (const mo of [{}, { power: true }, { special: true }]) {
    let s = duel(a, d);
    if (mo.special) { s = E.clone(s); s.players.p1.elixir = 5; }
    const o = E.odds(s, 'd4', TGT[a], mo);
    const c = { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 }, k = { ko: 0, wound: 0, none: 0, backfire: 0 };
    for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) {
      const r = E.apply(s, atk(s, a, Object.assign({ faces: [fa, fd] }, mo)));
      const cb = r.events.find(e => e.t === 'combat');
      c[cb.band]++; k[cb.kind]++;
      const i = (fa - 1) * 20 + fd - 1, tag = a + d + JSON.stringify(mo) + ' ' + fa + '/' + fd;
      assert.equal(o.bandGrid[i], BCH[cb.band], tag);
      assert.equal(o.kindGrid[i], KCH[cb.kind], tag);
      assert.deepEqual(cb.faces, [fa, fd]);
    }
    assert.deepEqual(c, cnt(o), a + d + JSON.stringify(mo));
    assert.deepEqual(k, { ko: Math.round(o.kinds.ko * 400), wound: Math.round(o.kinds.wound * 400), none: Math.round(o.kinds.none * 400), backfire: Math.round(o.kinds.backfire * 400) });
    assert.equal(o.bandGrid.length, 400); assert.equal(o.kindGrid.length, 400);
  }
});

/** the first face pair (attacker, defender) that gives `band` */
function facesFor(s, from, to, band, opts) {
  const o = E.odds(s, from, to, opts || {}), ch = D.COMBAT4.CHAR[band], i = o.bandGrid.indexOf(ch);
  assert.ok(i >= 0, 'no pair gives ' + band);
  return [Math.floor(i / 20) + 1, (i % 20) + 1];
}
const hit = (s, a, band, o) => E.apply(s, atk(s, a, Object.assign({ faces: facesFor(s, 'd4', TGT[a], band, o) }, o || {})));

test('C4 4: damage — Q graze on Q −2; P graze on N −1; N heavy on a full Q = K.O.; King: crit → 1 ❤ + armourCrack, then K.O.; non-lethal keeps armour', () => {
  let r = hit(duel('Q', 'Q'), 'Q', 'graze');
  assert.equal(at(r.state, 'd5').hp, 1); assert.equal(r.events.find(e => e.t === 'combat').dmgDef, 2);
  r = hit(duel('P', 'N'), 'P', 'graze');
  assert.equal(at(r.state, 'e5').hp, 2);
  r = hit(duel('N', 'Q'), 'N', 'heavy');
  const cb = r.events.find(e => e.t === 'combat');
  assert.equal(cb.killedDef, true); assert.equal(cb.kind, 'ko'); assert.equal(cb.band, 'heavy');
  // the King: a crit on a full armoured King deals 4 → he stays on 1, armour spent
  let s = duel('Q', 'K');
  r = hit(s, 'Q', 'crit');
  const k1 = at(r.state, 'd5'), c1 = r.events.find(e => e.t === 'combat');
  assert.equal(k1.hp, 1); assert.equal(k1.armour, false);
  assert.equal(c1.armourCrack, 'def'); assert.equal(c1.kind, 'wound'); assert.equal(c1.dmgDef, 3);
  assert.ok(r.events.some(e => e.t === 'armourCrack' && e.id === k1.id));
  // a second lethal blow K.O.s (p2 passes a quiet King move first)
  s = E.clone(r.state); s.turn = 'p1';
  r = hit(s, 'Q', 'graze');
  assert.equal(r.events.find(e => e.t === 'combat').killedDef, true);
  assert.deepEqual(E.isOver(r.state), { winner: 'p1', reason: 'regicide' });
  // a non-lethal blow does not spend the armour
  r = hit(duel('Q', 'K'), 'Q', 'graze');
  assert.equal(at(r.state, 'd5').hp, 2); assert.equal(at(r.state, 'd5').armour, true);
  assert.equal(r.events.find(e => e.t === 'combat').armourCrack, null);
  // an armoured King on 1 ❤ survives one more lethal blow
  r = hit(duel('Q', 'K', null, { hp: 1 }), 'Q', 'heavy');
  assert.equal(at(r.state, 'd5').hp, 1); assert.equal(at(r.state, 'd5').armour, false);
  // the King is never K.O.'d by one attack from full health (any band, even special + PERFECT)
  for (const c of L) {
    const sK = E.clone(duel(c, 'K')); sK.players.p1.elixir = 5;
    assert.equal(E.odds(sK, 'd4', TGT[c], { special: true, power: true }).ko, 0, c + '→K');
  }
  assert.deepEqual(E.odds(duel('Q', 'K'), 'd4', 'd5').dmg, { graze: 2, hit: 3, heavy: 4, crit: 4 });
});

test('C4 5: backfire — attacker −1; special and ranged turn it into a miss; a 1-❤ attacker dies, the defender side scores, the defender gets ⭐', () => {
  let s = duel('N', 'N');
  let r = hit(s, 'N', 'backfire');
  let cb = r.events.find(e => e.t === 'combat');
  assert.equal(cb.kind, 'backfire'); assert.equal(cb.dmgAtt, 1); assert.equal(at(r.state, 'd4').hp, 2);
  assert.equal(at(r.state, 'e6').blocks, 1, 'the defender blocked'); assert.equal(at(r.state, 'd4').wounds, 1);
  // special: the same faces are a MISS
  const f = facesFor(s, 'd4', 'e6', 'backfire');
  const s5 = E.clone(s); s5.players.p1.elixir = 5;
  const sp = E.odds(s5, 'd4', 'e6', { special: true });
  assert.equal(sp.p.backfire, 0); assert.equal(sp.kinds.backfire, 0);
  // 10 vs 20 on a special: margin −10 + 3 = −7 → miss; 1 vs 20: −19+3 = −16 → would be backfire → miss
  r = E.apply(s5, { type: 'attack', from: 'd4', to: 'e6', special: true, faces: [1, 20] });
  cb = r.events.find(e => e.t === 'combat');
  assert.equal(cb.band, 'miss'); assert.equal(cb.rawBand, 'backfire'); assert.equal(cb.dmgAtt, 0);
  assert.ok(f[0] <= 7);
  // ranged (a long-shaft Bishop shooting along a file): no backfire, no move-in
  const R = E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 3, setup: {
    p1: [{ sq: 'd2', cls: 'B', skills: ['longShaft'] }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'd4', cls: 'P', hp: 1 }, { sq: 'h8', cls: 'K' }] } });
  const ro = E.odds(R, 'd2', 'd4');
  assert.equal(ro.ranged, true); assert.equal(ro.p.backfire, 0);
  r = E.apply(R, { type: 'attack', from: 'd2', to: 'd4', faces: [1, 20] });
  assert.equal(r.events.find(e => e.t === 'combat').band, 'miss');
  r = E.apply(R, { type: 'attack', from: 'd2', to: 'd4', faces: [20, 1] });
  cb = r.events.find(e => e.t === 'combat');
  assert.equal(cb.killedDef, true); assert.equal(cb.movedIn, false); assert.ok(at(r.state, 'd2'), 'the shooter stays');
  // a 1-❤ attacker dies on its own backfire: the defender's side scores its material and the defender gets ⭐ + a K.O.
  s = duel('N', 'P', { hp: 1 });
  r = hit(s, 'N', 'backfire');
  cb = r.events.find(e => e.t === 'combat');
  assert.equal(cb.killedAtt, true); assert.equal(cb.killedDef, false); assert.equal(at(r.state, 'd4'), null);
  assert.equal(E.material(r.state, 'p2').pts, 3);
  assert.equal(at(r.state, 'e6').stars, 1); assert.equal(at(r.state, 'e6').kos, 1);
  const order = r.events.map(e => e.t).filter(t => ['combat', 'damage', 'death', 'star'].includes(t));
  assert.deepEqual(order, ['combat', 'damage', 'death', 'star']);
});

test('C4 6: faces — attacker d20(seed, ply, dieK), defender dieK+1, dieK += 2; same seed + actions ⇒ same faces with/without special or PERFECT', () => {
  const s = E.clone(duel('R', 'R')); s.players.p1.elixir = 5;
  const k = s.dieK, seed = s.cfg.seed, ply = s.ply;
  const want = [RNG.d20(seed, ply, k), RNG.d20(seed, ply, k + 1)];
  for (const o of [{}, { power: true }, { special: true }, { special: true, power: true }]) {
    const r = E.apply(s, Object.assign({ type: 'attack', from: 'd4', to: 'd5' }, o));
    const cb = r.events.find(e => e.t === 'combat');
    assert.deepEqual(cb.faces, want, JSON.stringify(o)); assert.equal(cb.face, want[0]);
    assert.equal(cb.totals.att, want[0] + cb.mods.att); assert.equal(cb.totals.def, want[1] + cb.mods.def);
    assert.equal(cb.margin, cb.totals.att - cb.totals.def);
  }
  // the next roll in the same ply reads dieK + 2 (resolveAttack face helper, and dieK bookkeeping)
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', faces: [10, 10] });
  assert.equal(r.state.ply, ply + 1); assert.equal(r.state.dieK, 0);
  const t = E.clone(s); t.dieK = 0;
  const w = { type: 'attack', from: 'd4', to: 'd5' };
  const st = E._.combatCtx(t, ix(t, 'd4'), ix(t, 'd5'), {});
  assert.equal(st.atkMod, 2); assert.equal(st.defMod, 2);
  const r2 = E.resolveAttack(t, w, 17, 4);
  assert.deepEqual(r2.events.find(e => e.t === 'combat').faces, [17, 4]);
});

test('C4 7: PERFECT +1 on the attacker only; special +3 and +1 ❤, no backfire; ★ +1 ATK each (cap 3); Legend +1 max ❤', () => {
  const s = E.clone(duel('N', 'N', { stars: 5 })); s.players.p1.elixir = 5;
  const o0 = E.odds(s, 'd4', 'e6'), op = E.odds(s, 'd4', 'e6', { power: true }), os = E.odds(s, 'd4', 'e6', { special: true });
  assert.equal(o0.atk.mod, 1 + 3, 'ATK 1 + ★ capped at 3'); assert.equal(o0.def.mod, 1);
  assert.equal(op.atk.mod, o0.atk.mod + 1); assert.equal(op.def.mod, o0.def.mod);
  assert.equal(os.atk.mod, o0.atk.mod + 3); assert.equal(os.def.mod, o0.def.mod);
  assert.deepEqual(o0.atk.lines.map(l => [l.label, l.value, l.kind]), [['ATK', 1, 'atk'], ['★', 3, 'stars']]);
  assert.deepEqual(o0.def.lines.map(l => [l.label, l.value, l.kind]), [['DEF', 1, 'def']]);
  assert.deepEqual(op.atk.lines.slice(-1).map(l => [l.label, l.value]), [['Perfect', 1]]);
  const spl = os.atk.lines.find(l => l.kind === 'special');
  assert.equal(spl.value, 3); assert.equal(spl.id, D.specialFor(at(s, 'd4').army, 'N').id); assert.equal(os.special, spl.id);
  assert.deepEqual(os.dmg, { graze: 3, hit: 4, heavy: 5, crit: 'ko' });
  assert.equal(os.mod, os.atk.mod - os.def.mod);
  assert.deepEqual(os.breakdown.slice(-1), [{ label: 'DEF', value: -1, kind: 'def' }], 'legacy breakdown: defence negated');
  // the special spends the bar; the King crit with the special deals 5
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', special: true, faces: [10, 10] });
  assert.equal(r.state.players.p1.elixir, 0);
  assert.deepEqual(r.events.filter(e => e.t === 'elixir' || e.t === 'combat').map(e => e.t).slice(0, 2), ['elixir', 'combat']);
  const sk = E.clone(duel('Q', 'K', null, { hp: 4 })); sk.players.p1.elixir = 5;
  assert.equal(E.odds(sk, 'd4', 'd5', { special: true }).dmg.crit, 5);
  // Legend: the third ★ adds 1 max ❤ and 1 ❤
  const l = duel('Q', 'P', { stars: 2 });
  const rl = E.apply(l, { type: 'attack', from: 'd4', to: 'd5', faces: [20, 1] });
  assert.equal(at(rl.state, 'd5').stars, 3); assert.equal(at(rl.state, 'd5').maxHp, 4); assert.equal(at(rl.state, 'd5').hp, 4);
  assert.ok(rl.events.some(e => e.t === 'legend'));
});

test('C4 8: event shape and order; move-in on a melee K.O. (any band); log line "13+2 vs 9+1 → +5 HEAVY"', () => {
  const s = duel('R', 'P', null, { hp: 1 });
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', faces: [3, 9] });    // 3+2 vs 9 → −4 = GRAZE, lethal on 1 ❤
  const cb = r.events.find(e => e.t === 'combat');
  for (const k of ['t', 'v', 'side', 'from', 'to', 'attId', 'defId', 'attCls', 'defCls', 'faces', 'face', 'totals', 'margin', 'mods', 'lines', 'band', 'kind',
    'dmgDef', 'dmgAtt', 'killedDef', 'killedAtt', 'armourCrack', 'movedIn', 'ranged', 'table', 'special', 'power', 'defHpBefore', 'defMax', 'attHpBefore', 'attMax', 'p', 'kinds', 'ko'])
    assert.ok(k in cb, 'combat event has ' + k);
  assert.equal(cb.v, 4); assert.equal(cb.band, 'graze'); assert.equal(cb.kind, 'ko'); assert.equal(cb.movedIn, true);
  assert.deepEqual(cb.totals, { att: 5, def: 9 }); assert.equal(cb.margin, -4);
  assert.deepEqual(cb.mods, { att: 2, def: 0 }); assert.equal(cb.defHpBefore, 1); assert.equal(cb.defMax, 2); assert.equal(cb.attMax, 3);
  assert.equal(cb.table, false); assert.equal(cb.special, null); assert.equal(cb.power, false);
  assert.ok(Math.abs(cb.ko - E.odds(s, 'd4', 'd5').ko) < 1e-12);
  assert.deepEqual(r.events.map(e => e.t).filter(t => ['combat', 'damage', 'death', 'move', 'star'].includes(t)), ['combat', 'damage', 'death', 'move', 'star']);
  assert.equal(at(r.state, 'd5').cls, 'R'); assert.equal(at(r.state, 'd4'), null);
  const log = r.state.log.find(l => l.kind === 'combat').text;
  assert.match(log, /\(d4\) attacks .* \(d5\): 3\+2 vs 9\+0 → -4 GRAZE\./);
  const h = E.apply(duel('N', 'N'), { type: 'attack', from: 'd4', to: 'e6', faces: [13, 9] });
  assert.match(h.state.log.find(l => l.kind === 'combat').text, /: 13\+1 vs 9\+1 → \+4 HIT\./);
  // a pawn K.O. on the last rank moves in and is promoted to a full-HP Queen (v4 HP 3)
  const pr = E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 2, setup: { p1: [{ sq: 'd7', cls: 'P' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e8', cls: 'N' }, { sq: 'h1', cls: 'K' }] } });
  const rp = E.apply(pr, { type: 'attack', from: 'd7', to: 'e8', faces: [20, 1] });
  assert.deepEqual(rp.events.map(e => e.t).filter(t => ['combat', 'damage', 'death', 'move', 'promote', 'star'].includes(t)), ['combat', 'damage', 'death', 'move', 'promote', 'star']);
  assert.equal(at(rp.state, 'e8').cls, 'Q'); assert.equal(at(rp.state, 'e8').hp, 3); assert.equal(at(rp.state, 'e8').maxHp, 3);
  // ranged: no move-in (C4 5); a miss changes nothing and counts a block
  const m = E.apply(duel('N', 'N'), { type: 'attack', from: 'd4', to: 'e6', faces: [5, 15] });
  const mc = m.events.find(e => e.t === 'combat');
  assert.equal(mc.band, 'miss'); assert.equal(mc.kind, 'none'); assert.equal(mc.blocked, true); assert.equal(at(m.state, 'e6').blocks, 1);
});

test('C4 9: outcomes() — Σn = 400, ≤ 6 rows sorted by n, each rep reproduces its row through apply(); legacy tier basic (20 faces)', () => {
  const cases = [['N', 'N', {}, {}], ['Q', 'K', {}, {}], ['P', 'Q', {}, {}], ['R', 'R', { hp: 1 }, { hp: 2 }], ['Q', 'K', { stars: 3 }, { hp: 1 }], ['N', 'R', {}, { hp: 5 }]];
  for (const [a, d, ax, dx] of cases) for (const mo of [{}, { power: true }, { special: true }]) {
    const s = E.clone(duel(a, d, ax, dx)); s.players.p1.elixir = 5;
    const rows = E.outcomes(s, 'd4', TGT[a], mo);
    assert.ok(rows.length >= 1 && rows.length <= 6, a + d + ' rows ' + rows.length);
    assert.equal(rows.reduce((x, r) => x + r.n, 0), 400);
    for (let k = 1; k < rows.length; k++) assert.ok(rows[k - 1].n >= rows[k].n, 'sorted');
    const o = E.odds(s, 'd4', TGT[a], mo);
    const kp = {}; rows.forEach(r => { kp[r.kind] = (kp[r.kind] || 0) + r.p; });
    Object.keys(o.kinds).forEach(k => assert.ok(Math.abs((kp[k] || 0) - o.kinds[k]) < 1e-12, a + d + ' kind ' + k));
    for (const row of rows) {
      const r = E.apply(s, atk(s, a, Object.assign({ faces: row.rep.slice() }, mo)));
      const def = r.state.board.find(p => p && p.id === at(s, TGT[a]).id), att = r.state.board.find(p => p && p.id === at(s, 'd4').id);
      assert.equal(def ? def.hp : 0, row.defHp, a + d + ' defHp'); assert.equal(att ? att.hp : 0, row.attHp, a + d + ' attHp');
      if (def) assert.equal(!!def.armour, row.defArmour);
      assert.equal(r.events.find(e => e.t === 'combat').kind, row.kind);
      assert.equal(Object.values(row.bands).reduce((x, y) => x + y, 0), row.n);
    }
  }
  // memoised: the same key gives the same (frozen) array
  const s = duel('N', 'N');
  assert.equal(E.outcomes(s, 'd4', 'e6'), E.outcomes(s, 'd4', 'e6'));
  assert.ok(Object.isFrozen(E.outcomes(s, 'd4', 'e6')[0]));
  // legacy: tier basic enumerates its 20 faces; rep = [face] reproduces each row
  const b = E.newMatch({ board: 'sekigahara8', tier: 'basic', seed: 5, setup: { p1: [{ sq: 'd4', cls: 'N' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e6', cls: 'R' }, { sq: 'h8', cls: 'K' }] } });
  const lr = E.outcomes(b, 'd4', 'e6');
  assert.equal(lr.reduce((x, r) => x + r.n, 0), 20);
  assert.ok(Math.abs(lr.reduce((x, r) => x + r.p, 0) - 1) < 1e-12);
  for (const row of lr) {
    const r = E.apply(b, { type: 'attack', from: 'd4', to: 'e6', faces: row.rep.slice() });
    const def = r.state.board.find(p => p && p.id === at(b, 'e6').id), att = r.state.board.find(p => p && p.id === at(b, 'd4').id);
    assert.equal(def ? def.hp : 0, row.defHp); assert.equal(att ? att.hp : 0, row.attHp);
  }
  assert.equal(E.outcomes(b, 'a3', 'e6'), null);
});

/** exact expected attacks to K.O. a full defender for an immortal attacker (port of v4-combat-ref.js attacksToKO) */
function attacksToKO(ac, dc) {
  const memo = {};
  function Ex(hp, arm) {
    const k = hp + ':' + arm;
    if (memo[k] != null) return memo[k];
    const rows = E.combat4({ cls: ac, hp: 99 }, { cls: dc, hp, armour: arm }).rows;
    let stay = 0, acc = 1;
    rows.forEach(r => { if (r.defHp <= 0) return; if (r.defHp === hp && r.defArmour === arm) stay += r.p; else acc += r.p * Ex(r.defHp, r.defArmour); });
    return (memo[k] = acc / (1 - stay));
  }
  return Ex(D.COMBAT4.CLS[dc].hp, dc === 'K');
}

test('C4 10: expected attacks to K.O. (exact Markov chain): Q→P 1.20, R→P 1.24, P→Q 3.16, N–N 1.93, Q→K 3.52, R→K 3.75', () => {
  const want = [['Q', 'P', 1.20], ['R', 'P', 1.24], ['P', 'Q', 3.16], ['N', 'N', 1.93], ['Q', 'K', 3.52], ['R', 'K', 3.75], ['P', 'R', 2.86], ['P', 'N', 2.62], ['P', 'K', 5.49]];
  for (const [a, d, x] of want) assert.ok(Math.abs(attacksToKO(a, d) - x) <= 0.005, a + '→' + d + ' ' + attacksToKO(a, d));
  // P1 gates: even ≤ 2.0, strong vs weak ≤ 1.3, weak vs strong ≤ 3.5 (material ladder), King 3.0–4.0 from Q/R
  assert.ok(attacksToKO('N', 'N') <= 2.0);
  assert.ok(attacksToKO('Q', 'K') >= 3 && attacksToKO('Q', 'K') <= 4);
});

test('C4 11: legacy tiers are untouched — v3 odds() keeps the single-die shape and 5·(14 + m) rule', () => {
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 5, setup: { p1: [{ sq: 'd4', cls: 'R' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'd5', cls: 'P' }, { sq: 'h8', cls: 'K' }] } });
  const o = E.odds(s, 'd4', 'd5');
  assert.equal(o.v, undefined); assert.ok(o.faces && o.need != null && o.critFrom === 20);
  for (const k of ['riposte', 'repelled', 'clash', 'hit', 'cut']) assert.ok(k in o.p, k);
  assert.ok(Math.abs(o.hit - 0.05 * (14 + o.mod)) < 1e-12);
  assert.equal(at(s, 'd4').hp, D.CLASSES.R.hp); assert.equal(s.rulesV, undefined);
});
