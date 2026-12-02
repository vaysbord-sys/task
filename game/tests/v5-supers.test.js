/* v5-supers.test.js — docs/V5-supers.md §1, §2, §4, §5, §8: one signature super per roster hero, inside the V4 opposed
 * roll. Every expected number is an exact count (/400; reroll /160000). Brute force goes through E.apply(…, faces). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, A = BC.ai, RNG = BC.rng;

const TYPES = ['aim', 'pierce', 'dmg', 'sure', 'reroll', 'exec', 'heal', 'ward', 'volley', 'stun'];
/** one roster hero per type (its rid gives the piece that super; the class comes from the setup) */
const HERO_OF = { aim: 'tokugawa.P1', pierce: 'tokugawa.N2', dmg: 'tokugawa.N1', sure: 'tokugawa.B1', reroll: 'tokugawa.B2',
  exec: 'tokugawa.P3', heal: 'tokugawa.P6', ward: 'tokugawa.Q', volley: 'tokugawa.P7', stun: 'tokugawa.R2' };
const TGT = { P: 'e5', N: 'e6', B: 'e5', R: 'd5', Q: 'd5', K: 'd5' };
const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
/** a v4 match: p1 attacker of class a on d4 (with the hero super of `type`), p2 defender of class d; Kings far away */
function duel(type, a, d, ax, dx, extra) {
  const p1 = [Object.assign({ sq: 'd4', cls: a }, type ? { persona: HERO_OF[type] } : {}, ax || {})];
  const p2 = [Object.assign({ sq: TGT[a], cls: d }, dx || {})];
  if (a !== 'K') p1.push({ sq: 'a1', cls: 'K' });
  if (d !== 'K') p2.push({ sq: 'h8', cls: 'K' });
  return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'v4', seed: 41, clock: { ms: D.MATCH_MS }, elixirStart: { p1: 5, p2: 5 },
    setup: { p1, p2 } }, extra || {}));
}
const hit = (a, o) => Object.assign({ type: 'attack', from: 'd4', to: TGT[a] }, o || {});
const combatOf = r => r.events.find(e => e.t === 'combat');
const GRUNT = { name: { en: 'Grunt', ru: 'Боец' } };        // a named setup piece is not stamped with a roster hero

// §4 reference: K.O. / Wound / Backfire % per option (full HP unless noted); reroll rounded to 2 decimals (/160000)
const PAIRS = { 'P→P': ['P', 'P'], 'N→N': ['N', 'N'], 'P→Q': ['P', 'Q'], 'Q→P': ['Q', 'P'], 'Q→Q': ['Q', 'Q'], 'N→N1': ['N', 'N', { hp: 1 }], 'Q→K': ['Q', 'K'] };
const REF = {
  plain:  ['42.75/31/5.25', '42.75/31/5.25', '19.5/42.25/11.25', '83.5/0/1.5', '42.75/31/5.25', '73.75/0/5.25', '0/73.75/5.25'],
  charge: ['83.5/0/0', '83.5/0/0', '42.75/31/0', '91/0/0', '83.5/0/0', '83.5/0/0', '0/83.5/0'],
  aim:    ['57.25/26.25/0', '57.25/26.25/0', '30/43.75/0', '91/0/0', '57.25/26.25/0', '83.5/0/0', '0/83.5/0'],
  pierce: ['47.5/29.75/0', '52.5/28/0', '34/43.25/0', '86.25/0/0', '61.75/24.5/0', '80.5/0/0', '0/86.25/0'],
  dmg:    ['77.25/0/3.75', '77.25/0/3.75', '34/32/9', '86.25/0/0.75', '77.25/0/3.75', '77.25/0/3.75', '0/77.25/3.75'],
  sure:   ['42.75/52/0', '42.75/52/0', '19.5/69.25/0', '98.5/0/0', '42.75/52/0', '94.75/0/0', '0/94.75/0'],
  reroll: ['53.97/39.14/1.38', '53.97/39.14/1.38', '26.96/58.41/4.30', '97.28/0/0.25', '53.97/39.14/1.38', '93.11/0/1.38', '0/93.11/1.38'],
  exec:   ['47.5/29.75/0', '47.5/29.75/0', '22.75/43.25/0', '86.25/0/0', '47.5/29.75/0', '88.75/0/0', '0/77.25/0'],
  heal:   ['52.5/28/0', '52.5/28/0', '26.25/43.75/0', '88.75/0/0', '52.5/28/0', '80.5/0/0', '0/80.5/0'],
  ward:   ['47.5/29.75/0', '47.5/29.75/0', '22.75/43.25/0', '86.25/0/0', '47.5/29.75/0', '77.25/0/0', '0/77.25/0'],
  volley: ['52.5/28/0', '52.5/28/0', '26.25/43.75/0', '88.75/0/0', '52.5/28/0', '80.5/0/0', '0/80.5/0'],
  stun:   ['52.5/28/0', '52.5/28/0', '26.25/43.75/0', '88.75/0/0', '52.5/28/0', '80.5/0/0', '0/80.5/0']
};
const pct = (x, dp) => +(x * 100).toFixed(dp);
const triple = (o, dp) => [pct(o.kinds.ko, dp), pct(o.kinds.wound, dp), pct(o.kinds.backfire, dp)];
const refTriple = str => str.split('/').map(Number);

test('V5 S1: SUPER_TYPES, 48 hero supers (types, VFX, RU names ≤ 14 without Latin), spread, costs per army, fallback', () => {
  const T = D.SUPER_TYPES;
  const want = { charge: [5, 3], aim: [2, 3], pierce: [2, 1], dmg: [4, 1], sure: [2, 0], reroll: [2, 0], exec: [1, 1], heal: [3, 2], ward: [3, 1], volley: [3, 2], stun: [3, 2] };
  assert.deepEqual(Object.keys(T).sort(), Object.keys(want).sort());
  Object.keys(want).forEach(k => { assert.equal(T[k].cost, want[k][0], k + ' cost'); assert.equal(T[k].aim, want[k][1], k + ' aim'); });
  assert.equal(T.exec.exec, 4); assert.equal(T.ward.ward, 2); assert.equal(T.heal.heal, 1); assert.equal(T.volley.volley, 1);
  assert.equal(T.dmg.dmg, 1); assert.equal(T.charge.dmg, 1); assert.ok(!T.dmg.noBf && !T.reroll.noBf, 'dmg / reroll keep the backfire');
  ['charge', 'aim', 'pierce', 'sure', 'exec', 'heal', 'ward', 'volley', 'stun'].forEach(k => assert.ok(T[k].noBf, k + ' no backfire'));
  const spread = {}, cost = {};
  let n = 0;
  Object.keys(D.ROSTER).forEach(army => {
    const seen = {};
    Object.keys(D.ROSTER[army]).forEach(slot => {
      const e = D.ROSTER[army][slot], h = D.HERO_SUPER[e.id];
      assert.ok(h, 'super for ' + e.id); n++;
      assert.equal(e.super, h, 'finalize stamps e.super');
      assert.ok(TYPES.indexOf(h.type) >= 0, e.id + ' type ' + h.type);
      assert.ok(D.SUPER_VFX.indexOf(h.vfx) >= 0, e.id + ' vfx ' + h.vfx);
      assert.ok(h.name.en && h.line.en && h.line.ru, e.id + ' strings');
      assert.ok([...h.name.ru].length <= 14, e.id + ' RU name ≤ 14: ' + h.name.ru);
      assert.equal(/[A-Za-z]/.test(h.name.ru + h.line.ru), false, e.id + ' RU without Latin');
      spread[h.type] = (spread[h.type] || 0) + 1; seen[h.type] = true;
      cost[army] = (cost[army] || 0) + T[h.type].cost;
      const r = D.superFor({ rid: e.id, cls: e.cls });
      assert.equal(r.type, h.type); assert.equal(r.cost, T[h.type].cost); assert.equal(r.name, h.name); assert.equal(r.vfx, h.vfx);
    });
    assert.equal(Object.keys(seen).length, 10, army + ' has all ten types');
  });
  assert.equal(n, 48);
  assert.deepEqual(spread, { aim: 6, pierce: 4, dmg: 6, sure: 4, reroll: 6, exec: 4, heal: 3, ward: 5, volley: 4, stun: 6 });
  assert.deepEqual(cost, { tokugawa: 40, maurya: 42, china: 40 });
  // the owner's favourites
  assert.equal(D.HERO_SUPER['china.Q'].name.ru, 'Я Чжао Цзылун');
  assert.equal(D.HERO_SUPER['tokugawa.P4'].name.ru, 'Переходи к нам');
  // fallback: campaign / generic / unknown → «Натиск», cost 5
  [null, {}, { rid: 'west.yukimura' }, { rid: 'nanda.x', cls: 'Q' }].forEach(p => {
    const r = D.superFor(p);
    assert.equal(r.type, 'charge'); assert.equal(r.cost, 5); assert.equal(r.name.ru, 'Натиск'); assert.equal(r.vfx, 'fx_charge');
  });
  // a promoted pawn keeps its hero and its super
  const s = duel(null, 'P', 'P', { persona: 'tokugawa.P8' });
  assert.equal(E.superOf(s, 'd4').name.ru, 'Я передумал');
  assert.equal(D.superFor(Object.assign({}, at(s, 'd4'), { cls: 'Q', promoted: true })).type, 'reroll');
  // i18n: type names and effect lines (EN + RU, RU without Latin)
  TYPES.concat(['charge']).forEach(k => {
    ['sup.t.' + k, 'sup.fx.' + k].forEach(key => {
      assert.ok(BC.i18n.DICT.en[key] && BC.i18n.DICT.ru[key], key);
      assert.equal(/[A-Za-z]/.test(BC.i18n.DICT.ru[key]), false, key + ' RU');
    });
  });
});

test('V5 S2: odds({super:true}) equals the §4 reference for 7 pairs × 10 types (+ plain, «Натиск»); combat4({super}) agrees', () => {
  Object.keys(REF).forEach(opt => {
    Object.keys(PAIRS).forEach((pk, j) => {
      const [a, d, dx] = PAIRS[pk];
      const type = TYPES.indexOf(opt) >= 0 ? opt : null;
      const s = duel(type, a, d, null, dx);
      const o = E.odds(s, 'd4', TGT[a], opt === 'charge' ? { special: true } : (type ? { super: true } : {}));
      assert.deepEqual(triple(o, 2), refTriple(REF[opt][j]), opt + ' ' + pk);
      const sk = Object.values(o.kinds).reduce((x, y) => x + y, 0), sp = Object.values(o.p).reduce((x, y) => x + y, 0);
      assert.ok(Math.abs(sk - 1) < 1e-12 && Math.abs(sp - 1) < 1e-12, opt + ' ' + pk + ' sums to 1');
      if (type) {
        assert.equal(o.super, D.superFor(HERO_OF[type]).id); assert.equal(o.superType, type);
        assert.equal(o.reroll === null, type !== 'reroll');
        const c4 = E.combat4({ cls: a }, Object.assign({ cls: d }, dx ? { hp: dx.hp, maxHp: D.COMBAT4.CLS[d].hp } : {}), { super: type });
        ['ko', 'wound', 'none', 'backfire'].forEach(k => assert.ok(Math.abs(c4.kinds[k] - o.kinds[k]) < 1e-12, 'combat4 ' + type + ' ' + pk + ' ' + k));
      } else assert.equal(o.super, null);
    });
  });
  // exact counts on the ones the spec quotes exactly
  const qq = E.odds(duel('reroll', 'Q', 'Q'), 'd4', 'd5', { super: true });
  assert.deepEqual(['ko', 'wound', 'none', 'backfire'].map(k => Math.round(qq.kinds[k] * 160000)), [86355, 62620, 8820, 2205]);
  assert.equal(qq.reroll, (84 + 21) / 400); assert.equal(qq.den, 160000);
  assert.equal(qq.headline.value, 54);
});

test('V5 S3: brute force — apply() over all 400 face pairs reproduces odds().kinds and odds().p for every non-reroll type', () => {
  const grid = [['P', 'P'], ['P', 'Q'], ['Q', 'P'], ['N', 'N', { hp: 1 }], ['Q', 'K']];
  TYPES.filter(t => t !== 'reroll').forEach(type => {
    grid.forEach(([a, d, dx]) => {
      const s = duel(type, a, d, null, dx), o = E.odds(s, 'd4', TGT[a], { super: true });
      const kc = { ko: 0, wound: 0, none: 0, backfire: 0 }, bc = { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 };
      for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) {
        const c = combatOf(E.apply(s, hit(a, { super: true, faces: [fa, fd] }), { sim: true }));
        assert.deepEqual(c.faces, [fa, fd]); assert.equal(c.rerolled, null);
        kc[c.kind]++; bc[c.band]++;
      }
      Object.keys(kc).forEach(k => assert.equal(kc[k], Math.round(o.kinds[k] * 400), type + ' ' + a + '→' + d + ' ' + k));
      Object.keys(bc).forEach(k => assert.equal(bc[k], Math.round(o.p[k] * 400), type + ' ' + a + '→' + d + ' band ' + k));
      if (T_NOBF(type)) assert.equal(kc.backfire, 0, type + ' never backfires');
    });
  });
  // dmg keeps the backfire
  const s = duel('dmg', 'P', 'P');
  assert.equal(combatOf(E.apply(s, hit('P', { super: true, faces: [1, 20] }), { sim: true })).kind, 'backfire');
});
function T_NOBF(type) { return !!D.SUPER_TYPES[type].noBf; }

test('V5 S4: reroll — exact over all 160 000 four-face sequences (Q→Q); first pair + conditional second pair for other pairs', () => {
  // the full brute force: every (fA, fD, fA2, fD2)
  const s = duel('reroll', 'Q', 'Q'), o = E.odds(s, 'd4', 'd5', { super: true });
  const kc = { ko: 0, wound: 0, none: 0, backfire: 0 };
  let rer = 0;
  for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) for (let f3 = 1; f3 <= 20; f3++) for (let f4 = 1; f4 <= 20; f4++) {
    const c = combatOf(E.apply(s, hit('Q', { super: true, faces: [fa, fd, f3, f4] }), { sim: true }));
    kc[c.kind]++;
    if (c.rerolled) { rer++; assert.deepEqual(c.rerolled, [fa, fd]); assert.deepEqual(c.faces, [f3, f4]); }
  }
  assert.deepEqual(kc, { ko: 86355, wound: 62620, none: 8820, backfire: 2205 });
  Object.keys(kc).forEach(k => assert.equal(kc[k], Math.round(o.kinds[k] * 160000)));
  assert.equal(rer, 105 * 400, 'thrown again exactly on the 105 none/backfire first pairs');
  // other pairs: the second pair matters only after a bad first pair
  [['P', 'Q'], ['Q', 'P'], ['N', 'N', { hp: 1 }], ['Q', 'K']].forEach(([a, d, dx]) => {
    const s2 = duel('reroll', a, d, null, dx), o2 = E.odds(s2, 'd4', TGT[a], { super: true });
    const k2 = { ko: 0, wound: 0, none: 0, backfire: 0 }, b2 = { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 };
    for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) {
      const c0 = combatOf(E.apply(s2, hit(a, { super: true, faces: [fa, fd, 10, 10] }), { sim: true }));
      if (!c0.rerolled) { k2[c0.kind] += 400; b2[c0.band] += 400; continue; }
      for (let f3 = 1; f3 <= 20; f3++) for (let f4 = 1; f4 <= 20; f4++) {
        const c = combatOf(E.apply(s2, hit(a, { super: true, faces: [fa, fd, f3, f4] }), { sim: true }));
        k2[c.kind]++; b2[c.band]++;
      }
    }
    Object.keys(k2).forEach(k => assert.equal(k2[k], Math.round(o2.kinds[k] * 160000), 'reroll ' + a + '→' + d + ' ' + k));
    Object.keys(b2).forEach(k => assert.equal(b2[k], Math.round(o2.p[k] * 160000), 'reroll ' + a + '→' + d + ' band ' + k));
    // the formula of §1.1 from the plain first table
    const p0 = E.odds(duel(null, a, d, null, dx), 'd4', TGT[a]), bad = Math.round((p0.kinds.none + p0.kinds.backfire) * 400);
    ['ko', 'wound'].forEach(k => { const n = Math.round(p0.kinds[k] * 400); assert.equal(Math.round(o2.kinds[k] * 160000), n * 400 + bad * n); });
    assert.equal(o2.reroll, bad / 400);
    assert.equal(o2.bandGrid, p0.bandGrid, 'the strips stay the first-throw grids');
  });
});

test('V5 S5: outcomes({super:true}) rows reproduce through apply(…, faces: rep); reroll rows carry den 160000', () => {
  TYPES.forEach(type => {
    [['Q', 'Q'], ['P', 'Q'], ['N', 'N', { hp: 1 }], ['Q', 'K']].forEach(([a, d, dx]) => {
      const s = duel(type, a, d, null, dx), rows = E.outcomes(s, 'd4', TGT[a], { super: true });
      const den = type === 'reroll' ? 160000 : 400;
      assert.equal(rows.reduce((x, r) => x + r.n, 0), den, type + ' rows cover all');
      rows.forEach(r => {
        if (type === 'reroll') assert.equal(r.den, 160000);
        const res = E.apply(s, hit(a, { super: true, faces: r.rep }), { sim: true }), c = combatOf(res);
        assert.equal(c.kind, r.kind, type + ' ' + a + '→' + d + ' rep ' + r.rep);
        const def = res.state.board[ix(s, TGT[a])], att = res.state.board[ix(s, c.movedIn ? TGT[a] : 'd4')];
        assert.equal(c.killedDef ? 0 : def.hp, r.defHp);
        if (!c.killedAtt && !c.movedIn && type !== 'heal') assert.equal(att.hp, r.attHp);     // rows are the blow itself; heal comes after
        if (type === 'reroll') assert.equal(r.rep.length, r.kind === 'ko' || r.kind === 'wound' ? 2 : 4);
      });
    });
  });
});

test('V5 S6: pierce ignores DEF / Guard / Forest / Palisade lines; Royal Armour still holds; exec only vs the wounded; sure remaps', () => {
  // DEF + Guard (a warded defender) + Forest
  let s = duel('pierce', 'Q', 'Q', null, null, { skirmish: { levels: false, terrain: { forest: ['d5'] } } });
  s.board[ix(s, 'd5')].guard = 2;
  const plain = E.odds(s, 'd4', 'd5'), pc = E.odds(s, 'd4', 'd5', { super: true });
  assert.deepEqual(plain.def.lines.map(l => l.kind).sort(), ['def', 'grd', 'grd']);
  assert.equal(plain.def.mod, 3 + 2 + 1);
  assert.deepEqual(pc.def.lines, []); assert.equal(pc.def.mod, 0);
  assert.ok(pc.atk.lines.some(l => l.kind === 'special' && l.value === 1 && l.label === 'Dragonfly Cutter'));
  // Palisade
  s = duel('pierce', 'Q', 'Q', null, null, { skirmish: { levels: false, terrain: { palisade: ['d5'] } } });
  assert.ok(E.odds(s, 'd4', 'd5').def.lines.some(l => l.label === 'Palisade'));
  assert.equal(E.odds(s, 'd4', 'd5', { super: true }).def.mod, 0);
  // Royal Armour: a pierced King at full HP still cannot be knocked out in one blow
  const k = E.odds(duel('pierce', 'Q', 'K'), 'd4', 'd5', { super: true });
  assert.equal(k.kinds.ko, 0); assert.equal(k.def.mod, 0);
  // exec: +1 vs full HP, +5 vs wounded
  const e0 = E.odds(duel('exec', 'N', 'N'), 'd4', 'e6', { super: true }), e1 = E.odds(duel('exec', 'N', 'N', null, { hp: 2 }), 'd4', 'e6', { super: true });
  assert.equal(e0.atk.lines.find(l => l.kind === 'special').value, 1);
  assert.equal(e1.atk.lines.find(l => l.kind === 'special').value, 5);
  // sure: no miss band (miss → graze), backfire → miss
  const s0 = E.odds(duel(null, 'P', 'Q'), 'd4', 'e5'), s1 = E.odds(duel('sure', 'P', 'Q'), 'd4', 'e5', { super: true });
  assert.equal(s1.p.backfire, 0);
  assert.equal(s1.p.miss, s0.p.backfire);
  assert.equal(s1.p.graze, s0.p.miss + s0.p.graze);
  // sure / reroll add no breakdown line (aim 0); the odds still name the super
  assert.ok(!s1.atk.lines.some(l => l.kind === 'special')); assert.equal(s1.superType, 'sure');
});

test('V5 S7: after-effects — heal, ward (guard v2 to the owner\'s next turn), volley (best neighbour, never K.O.), stun (not Kings)', () => {
  // heal: wounded attacker +1 on a landing blow, up to max; nothing on a miss
  let s = duel('heal', 'N', 'N', { hp: 1 });
  let r = E.apply(s, hit('N', { super: true, faces: [8, 10] }));       // 8+1+2 vs 10+1 → graze, 2 ❤
  let c = combatOf(r);
  assert.equal(c.kind, 'wound');
  assert.ok(r.events.some(e => e.t === 'heal' && e.source === 'super' && e.amount === 1));
  assert.equal(at(r.state, 'd4').hp, 2);
  r = E.apply(s, hit('N', { super: true, faces: [1, 20] }));
  assert.equal(combatOf(r).kind, 'none'); assert.ok(!r.events.some(e => e.t === 'heal'));
  r = E.apply(duel('heal', 'N', 'N'), hit('N', { super: true, faces: [8, 10] }));
  assert.ok(!r.events.some(e => e.t === 'heal'), 'full HP: no heal');
  { const rr = E.apply(s, hit('N', { super: true, faces: [8, 10] })).events;          // after-effects follow the blow
    assert.ok(rr.findIndex(e => e.t === 'combat') < rr.findIndex(e => e.t === 'heal')); }

  // ward: guard +2 effect on the attacker until p1's next turn; the defence line shows for p2's attack
  s = duel('ward', 'Q', 'Q');
  r = E.apply(s, hit('Q', { super: true, faces: [1, 20] }));
  const eff = r.events.find(e => e.t === 'effect');
  assert.ok(eff && eff.effect.kind === 'guard' && eff.effect.data.v === 2 && eff.effect.card === 'super:tokugawa_Q' && eff.effect.expires === 'ownerNextTurn');
  let st = r.state;
  assert.equal(at(st, 'd4').guard, 2);
  const od = E.odds(st, 'd5', 'd4');
  assert.ok(od.def.lines.some(l => l.label === 'Guard' && l.value === 2), 'Guard +2 shows as a defence line');
  st = E.apply(st, { type: 'move', from: 'h8', to: 'g8' }).state;          // p2 moves → p1's turn starts
  assert.equal(at(st, 'd4').guard, 0, 'ward ends at the owner\'s next turn');
  assert.equal(st.effects.length, 0);

  // volley: the most valuable other enemy around the target with ≥ 2 ❤ loses 1 ❤ (never K.O.)
  s = E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 41, clock: { ms: D.MATCH_MS }, elixirStart: { p1: 5, p2: 5 },
    setup: { p1: [{ sq: 'd4', cls: 'P', persona: 'tokugawa.P7' }, { sq: 'a1', cls: 'K' }],
      p2: [{ sq: 'e5', cls: 'P' }, { sq: 'f6', cls: 'R' }, { sq: 'f5', cls: 'P' }, { sq: 'd6', cls: 'Q', hp: 1 }, { sq: 'h8', cls: 'K' }] } });
  r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', super: true, faces: [8, 10] });
  c = combatOf(r);
  assert.equal(c.kind, 'wound'); assert.equal(c.volley, 'f6');
  assert.ok(r.events.some(e => e.t === 'damage' && e.source === 'super' && e.sq === 'f6' && e.amount === 1 && e.hp === 2));
  assert.equal(at(r.state, 'd6').hp, 1, 'the 1 ❤ Queen is skipped');
  r = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', super: true, faces: [1, 20] });
  assert.equal(combatOf(r).volley, null, 'no splash on a miss');
  assert.equal(E._.volleyTarget(s, ix(s, 'e5'), 'p1'), ix(s, 'f6'));

  // stun: a wounded survivor (not a King) skips its owner's next turn; cleared after that turn
  s = duel('stun', 'R', 'R', null, null);
  r = E.apply(s, hit('R', { super: true, faces: [8, 10] }));
  c = combatOf(r);
  assert.equal(c.kind, 'wound'); assert.equal(c.stunned, 'd5');
  assert.ok(r.events.some(e => e.t === 'status' && e.status === 'stun' && e.on && e.sq === 'd5'));
  st = r.state;
  assert.equal(at(st, 'd5').status.stun, true);
  assert.equal(E.legalMoves(st, 'd5').length, 0, 'stunned: no moves on its turn');
  st = E.apply(st, { type: 'move', from: 'h8', to: 'g8' }).state;
  assert.equal(at(st, 'd5').status.stun, false, 'cleared at the end of that turn');
  r = E.apply(s, hit('R', { super: true, faces: [1, 20] }));
  assert.equal(at(r.state, 'd5').status.stun, false, 'no stun without a wound');
  // Kings are immune
  s = duel('stun', 'Q', 'K');
  r = E.apply(s, hit('Q', { super: true, faces: [12, 5] }));
  c = combatOf(r);
  assert.ok(c.dmgDef > 0 && !c.killedDef);
  assert.equal(c.stunImmune, true); assert.equal(at(r.state, 'd5').status.stun, false);
});

test('V5 S8: elixir — cost paid first (reason super), illegal when short, never with «Натиск»; legalActions({supers}) only when affordable', () => {
  const s = duel('pierce', 'N', 'N');
  const r = E.apply(s, hit('N', { super: true }));
  const ev = r.events.find(e => e.t === 'elixir' && e.reason === 'super');
  assert.ok(ev); assert.equal(ev.delta, -2); assert.equal(ev.value, 3); assert.equal(ev.id, 'tokugawa_N2');
  assert.ok(r.events.indexOf(ev) < r.events.findIndex(e => e.t === 'combat'));
  assert.equal(r.state.players.p1.supers, 1); assert.equal(r.state.players.p1.specials, 0);
  const c = combatOf(r);
  assert.equal(c.super, 'tokugawa_N2'); assert.equal(c.superType, 'pierce'); assert.equal(c.special, null);
  const s1 = duel('pierce', 'N', 'N', null, null, { elixirStart: { p1: 0, p2: 0 } });
  assert.equal(s1.players.p1.elixir, 1);
  assert.throws(() => E.apply(s1, hit('N', { super: true })), /not enough elixir/);
  assert.throws(() => E.apply(s, hit('N', { super: true, special: true })), /cannot be combined/);
  // «Натиск» (special) still works and pays 5
  const sp = E.apply(s, hit('N', { special: true }));
  assert.ok(sp.events.some(e => e.t === 'elixir' && e.reason === 'special' && e.delta === -5));
  assert.equal(combatOf(sp).super, null);
  // legalActions
  assert.ok(!E.legalActions(s).some(a => a.super), 'off by default');
  assert.ok(E.legalActions(s, { supers: true }).some(a => a.super && a.from === 'd4'));
  assert.ok(!E.legalActions(s1, { supers: true }).some(a => a.super), 'not affordable');
  const g = duel(null, 'N', 'N', GRUNT);                              // no hero: «Натиск» only (special), no super variant
  assert.ok(!E.legalActions(g, { supers: true }).some(a => a.super));
});

test('V5 S9: faces — a non-rerolling super keeps the plain faces; reroll throws d20(seed, ply, dieK+2/+3) only after none/backfire', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const mk = t => duel(t, 'Q', 'Q', null, null, { seed });
    const plain = combatOf(E.apply(mk('aim'), hit('Q'))).faces;
    TYPES.filter(t => t !== 'reroll').forEach(t => assert.deepEqual(combatOf(E.apply(mk(t), hit('Q', { super: true }))).faces, plain, t + ' seed ' + seed));
    const s = mk('reroll'), c = combatOf(E.apply(s, hit('Q', { super: true })));
    const f0 = [RNG.d20(seed, s.ply, s.dieK), RNG.d20(seed, s.ply, s.dieK + 1)];
    assert.deepEqual(f0, plain);
    const t = E.odds(mk(null), 'd4', 'd5'), k0 = t.kindGrid[(f0[0] - 1) * 20 + f0[1] - 1];
    if (k0 === 'N' || k0 === 'F') {
      assert.deepEqual(c.rerolled, f0);
      assert.deepEqual(c.faces, [RNG.d20(seed, s.ply, s.dieK + 2), RNG.d20(seed, s.ply, s.dieK + 3)]);
    } else { assert.equal(c.rerolled, null); assert.deepEqual(c.faces, f0); }
    // determinism: same seed + same action ⇒ same faces
    assert.deepEqual(combatOf(E.apply(s, hit('Q', { super: true }))).faces, c.faces);
  }
});

test('V5 S10: supersFor(state, from, to) lists plain / hero / «Натиск» with cost, affordability, exact odds and deltas', () => {
  const s = duel('pierce', 'N', 'N', null, null, { elixirStart: { p1: 1, p2: 0 } });   // p1 reads 2
  const L = E.supersFor(s, 'd4', 'e6');
  assert.deepEqual(L.map(o => o.slot), ['plain', 'hero', 'charge']);
  const [p, h, ch] = L;
  assert.equal(p.cost, 0); assert.equal(p.affordable, true); assert.deepEqual(p.delta, { ko: 0, wound: 0, backfire: 0 });
  assert.equal(h.id, 'tokugawa_N2'); assert.equal(h.type, 'pierce'); assert.equal(h.cost, 2); assert.equal(h.affordable, true);
  assert.equal(h.name.ru, 'Тонбокири'); assert.equal(h.vfx, 'fx_pierce'); assert.equal(h.fx, 'sup.fx.pierce');
  assert.deepEqual(h.action, { super: true, special: false });
  assert.equal(h.ko, E.odds(s, 'd4', 'e6', { super: true }).ko);
  assert.equal(h.delta.ko, h.ko - p.ko); assert.ok(h.delta.ko > 0);
  assert.equal(ch.cost, 5); assert.equal(ch.affordable, false); assert.equal(ch.missing, 3); assert.deepEqual(ch.action, { super: false, special: true });
  assert.equal(ch.ko, E.odds(s, 'd4', 'e6', { special: true }).ko);
  const pw = E.supersFor(s, 'd4', 'e6', { power: true });
  assert.equal(pw[1].ko, E.odds(s, 'd4', 'e6', { super: true, power: true }).ko);
  assert.deepEqual(E.supersFor(duel(null, 'N', 'N', GRUNT), 'd4', 'e6').map(o => o.slot), ['plain', 'charge'], 'no hero super for a generic piece');
  assert.equal(E.supersFor(s, 'd4', 'h1'), null);
  const v3 = E.newMatch({ tier: 'v3', board: 'sekigahara8', seed: 3, clock: { ms: D.MATCH_MS } });
  assert.equal(E.supersFor(v3, 'e2', 'e7'), null, 'no supers on the single-die tier');
});

test('V5 S11: legacy tiers untouched — v3 ignores opts.super, rejects {super}, no super variants; V4 special numbers unchanged', () => {
  const v3 = E.newMatch({ tier: 'v3', board: 'sekigahara8', seed: 5, clock: { ms: D.MATCH_MS },
    setup: { p1: [{ sq: 'd4', cls: 'N' }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e6', cls: 'N' }, { sq: 'h8', cls: 'K' }] } });
  assert.deepEqual(E.odds(v3, 'd4', 'e6', { super: true }), E.odds(v3, 'd4', 'e6'));
  assert.throws(() => E.apply(v3, { type: 'attack', from: 'd4', to: 'e6', super: true }), /two-dice tier/);
  assert.ok(!E.legalActions(v3, { supers: true, specials: true }).some(a => a.super));
  const r3 = A.plan(v3, 'veteran', null, {});
  assert.ok(!('super' in r3.action));
  // V4 «Натиск» path: same counts as docs/V4-combat.md (N→N 334 / 345 with PERFECT); super is ignored next to special
  const s = duel('pierce', 'N', 'N');
  assert.equal(Math.round(E.odds(s, 'd4', 'e6', { special: true }).ko * 400), 334);
  assert.equal(Math.round(E.odds(s, 'd4', 'e6', { special: true, power: true }).ko * 400), 345);
  assert.deepEqual(E.odds(s, 'd4', 'e6', { special: true, super: true }).kinds, E.odds(s, 'd4', 'e6', { special: true }).kinds);
  assert.equal(Math.round(E.combat4({ cls: 'N' }, { cls: 'N' }).ko * 400), 171);
});

test('V5 S12: AI post-pass (§5) — deterministic, exec on a 1 ❤ Queen, no stun value on a King, Easy uses supers, AI games stay legal', () => {
  // exec on a 1 ❤ Queen as soon as elixir ≥ 1
  [0, 2, 4].forEach(e0 => {
    const s = duel('exec', 'P', 'Q', null, { hp: 1 }, { elixirStart: { p1: e0, p2: 0 } });
    const a = A.superPick(s, hit('P', { power: false }), 'veteran');
    assert.equal(a.super, true, 'elixir ' + s.players.p1.elixir); assert.equal(a.special, false);
    assert.equal(A.superPick(s, hit('P', { power: false }), 'veteran').super, true, 'deterministic');
  });
  // stun's after-effect is worth nothing against a King
  const sk = duel('stun', 'Q', 'K'), o = E.odds(sk, 'd4', 'd5', { super: true });
  const att = at(sk, 'd4'), K = at(sk, 'd5');
  assert.equal(A.superValue(sk, att, K, ix(sk, 'd5'), o, D.superFor(att)), A.superValue(sk, att, K, ix(sk, 'd5'), o, null));
  const sq = duel('stun', 'Q', 'Q'), oq = E.odds(sq, 'd4', 'd5', { super: true });
  assert.ok(A.superValue(sq, at(sq, 'd4'), at(sq, 'd5'), ix(sq, 'd5'), oq, D.superFor(at(sq, 'd4'))) > A.superValue(sq, at(sq, 'd4'), at(sq, 'd5'), ix(sq, 'd5'), oq, null));
  // plain stays plain with nothing to spend; non-attacks pass through
  const s0 = duel('aim', 'N', 'N', null, null, { elixirStart: { p1: 0, p2: 0 } });
  const p0 = A.superPick(Object.assign({}, s0, { players: Object.assign({}, s0.players, { p1: Object.assign({}, s0.players.p1, { elixir: 0 }) }) }), hit('N'), 'warlord');
  assert.equal(p0.super, false); assert.equal(p0.special, false);
  assert.deepEqual(A.superPick(s0, { type: 'move', from: 'a1', to: 'a2' }, 'veteran'), { type: 'move', from: 'a1', to: 'a2' });
  // Easy: ≥ 20 % of affordable attacks whose super adds ≥ 10 K.O. points use it (seeded 35 % coin), never «Натиск» first
  let n = 0, used = 0;
  for (let seed = 1; n < 200; seed++) {
    const s = duel('aim', 'N', 'N', null, null, { seed });
    n++;
    const a = A.superPick(s, hit('N'), 'rookie');
    if (a.super) used++;
    assert.equal(a.special, false);
  }
  assert.ok(used >= 40 && used <= 110, 'Easy used the super on ' + used + ' / 200');
  // AI-vs-AI v4 matches: attacks carry super/special booleans (never both, always affordable) and stay legal
  let supers = 0;
  [['veteran', 'warlord'], ['rookie', 'veteran']].forEach((pr, g) => {
    let s = E.newMatch({ tier: 'v4', board: 'sekigahara8', mode: 'ai', seed: 7100 + g, armies: { p1: ['tokugawa', 'maurya'][g], p2: 'china' },
      ai: { p1: pr[0], p2: pr[1] }, human: [], clock: { ms: 120000 } });
    let clock = 120000, guard = 0;
    while (!s.over && guard++ < 400) {
      if (clock <= 0) { s = E.apply(s, { type: 'timeUp' }).state; break; }
      const lv = s.turn === 'p1' ? pr[0] : pr[1], a = A.choose(s, lv, null, { timeLeftMs: clock });
      if (a.type === 'attack') {
        assert.equal(typeof a.super, 'boolean'); assert.equal(typeof a.special, 'boolean');
        assert.ok(!(a.super && a.special));
        if (a.super) { supers++; assert.ok(s.players[s.turn].elixir >= D.superFor(at(s, a.from)).cost); }
      }
      s = E.apply(s, a).state;
      clock -= 4000;
    }
    assert.ok(s.over);
  });
  assert.ok(supers > 0, 'the AI uses supers');
  // plan(…, {supers:false}) keeps the V4 decision
  const sp = duel('exec', 'P', 'Q', null, { hp: 1 });
  assert.ok(!A.plan(sp, 'veteran', null, { supers: false }).action.super);
});
